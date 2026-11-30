import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { lockPractice, normalize, REPLY_LEASE_MS, type Tx } from "../practices/state.js";
import { ProviderError, type ProviderFailure } from "../conversation/provider.js";
import { snapshotSchema } from "../scenarios/configuration.js";
import { MAX_FEEDBACK_MESSAGES, type FeedbackMessage } from "./prompt.js";
import { RUBRIC_VERSION } from "./rubric.js";
import { validateFeedback, type ValidatedFeedback } from "./validation.js";
import type { FeedbackProvider } from "./gemini.js";

/** Menos de tres mensajes del usuario no permiten evaluar participación. */
export const MIN_USER_MESSAGES = 3;
export const FEEDBACK_PROMPT_VERSION = "feedback-1";

export interface FeedbackView {
  status: string;
  summary?: string;
  strengths?: ValidatedFeedback["strengths"];
  practiceAreas?: ValidatedFeedback["practiceAreas"];
  suggestion?: string;
  fallbackUsed?: boolean;
  model?: string;
  errorCode?: string | null;
  notice?: string;
}

function conflict(code: string, message: string) {
  return new AppError(409, code, message);
}

const notice = "La retroalimentación estará disponible cuando termine la generación.";

/** Expira un intento vencido para permitir un reintento sin duplicar resultados. */
async function expireAttempt(tx: Tx, row: { id: string; feedbackStatus: string; feedbackLeaseUntil: Date | null }, now: Date) {
  if (row.feedbackStatus !== "PROCESSING" || !row.feedbackLeaseUntil || row.feedbackLeaseUntil > now) return row.feedbackStatus;
  const updated = await tx.practiceSession.update({ where: { id: row.id }, data: {
    feedbackStatus: "FAILED", feedbackErrorCode: "TIMEOUT", feedbackAttemptId: null, feedbackLeaseUntil: null } });
  return updated.feedbackStatus;
}

export class FeedbackService {
  constructor(
    private readonly db: PrismaClient,
    private readonly provider: FeedbackProvider | null,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** Estado actual del feedback sin generar nada. */
  async status(userId: string, id: string) {
    const row = await this.db.practiceSession.findFirst({ where: { id, userId }, include: { feedback: true } });
    if (!row) throw new AppError(404, "NOT_FOUND", "Práctica no encontrada.");
    return this.view(row);
  }

  async request(userId: string, id: string, options: { retry?: boolean } = {}) {
    const claimed = await this.db.$transaction(async (tx) => {
      const now = this.clock();
      const row = await normalize(tx, await lockPractice(tx, userId, id), now);
      if (row.status !== "COMPLETED") throw conflict("PRACTICE_NOT_COMPLETED", "Finaliza la práctica antes de solicitar retroalimentación.");
      if (!this.provider || row.provider === "SIMULATED") {
        await tx.practiceSession.update({ where: { id }, data: { feedbackStatus: "NOT_AVAILABLE" } });
        throw conflict("FEEDBACK_NOT_AVAILABLE", "La retroalimentación no está disponible para prácticas simuladas.");
      }

      const existing = await tx.feedback.findUnique({ where: { sessionId: id } });
      if (existing) return { state: "READY" as const };

      const status = await expireAttempt(tx, row, now);
      if (status === "READY") return { state: "READY" as const };
      if (status === "INSUFFICIENT") return { state: "INSUFFICIENT" as const };
      if (options.retry && status !== "FAILED") throw conflict("FEEDBACK_NOT_RETRYABLE", "No hay un intento fallido que reintentar.");
      if (!options.retry && status === "FAILED") throw conflict("FEEDBACK_FAILED", "El intento anterior falló; solicita el reintento.");
      if (!options.retry && (status === "PENDING" || status === "PROCESSING")) return { state: "PENDING" as const };

      const userMessages = await tx.message.count({ where: { sessionId: id, role: "USER" } });
      if (userMessages < MIN_USER_MESSAGES) {
        await tx.practiceSession.update({ where: { id }, data: { feedbackStatus: "INSUFFICIENT", feedbackErrorCode: null } });
        return { state: "INSUFFICIENT" as const };
      }

      const attemptId = randomUUID();
      await tx.practiceSession.update({ where: { id }, data: {
        feedbackStatus: "PROCESSING", feedbackAttemptId: attemptId,
        feedbackLeaseUntil: new Date(now.getTime() + REPLY_LEASE_MS), feedbackErrorCode: null } });

      const messages = await tx.message.findMany({ where: { sessionId: id }, orderBy: { sequence: "asc" },
        take: MAX_FEEDBACK_MESSAGES, select: { role: true, content: true } });
      return {
        state: "GENERATE" as const,
        attemptId,
        snapshot: snapshotSchema.parse(row.scenarioSnapshot),
        difficulty: row.difficulty,
        fallbackUsed: row.fallbackMode,
        messages: messages as FeedbackMessage[],
      };
    });

    if (claimed.state === "READY") return this.status(userId, id);
    if (claimed.state === "INSUFFICIENT") return this.status(userId, id);
    if (claimed.state === "PENDING") return this.status(userId, id);

    let generated: ValidatedFeedback | undefined;
    let failure: ProviderFailure | null = null;
    try {
      const raw = await this.provider!.generate({
        snapshot: claimed.snapshot, difficulty: claimed.difficulty, messages: claimed.messages,
      });
      generated = validateFeedback(raw, claimed.messages.filter((message) => message.role === "USER").map((message) => message.content));
    } catch (error) {
      failure = error instanceof ProviderError ? error.reason : "ERROR";
    }

    await this.db.$transaction(async (tx) => {
      const row = await tx.practiceSession.findFirst({ where: { id, userId } });
      // Borrado o intento reemplazado: no resucitar datos ni duplicar resultados.
      if (!row || row.feedbackAttemptId !== claimed.attemptId) return;
      if (generated) {
        await tx.feedback.upsert({
          where: { sessionId: id },
          create: { sessionId: id, summary: generated.summary,
            strengths: generated.strengths as unknown as Prisma.InputJsonValue,
            practiceAreas: generated.practiceAreas as unknown as Prisma.InputJsonValue,
            suggestion: generated.suggestion,
            fallbackUsed: claimed.fallbackUsed, model: this.provider!.model,
            promptVersion: FEEDBACK_PROMPT_VERSION, rubricVersion: RUBRIC_VERSION },
          update: {},
        });
        await tx.practiceSession.update({ where: { id }, data: {
          feedbackStatus: "READY", feedbackAttemptId: null, feedbackLeaseUntil: null, feedbackErrorCode: null } });
      } else {
        await tx.practiceSession.update({ where: { id }, data: {
          feedbackStatus: "FAILED", feedbackAttemptId: null, feedbackLeaseUntil: null, feedbackErrorCode: failure ?? "ERROR" } });
      }
    });

    return this.status(userId, id);
  }

  private view(row: { feedbackStatus: string; feedbackErrorCode: string | null;
    feedback: { summary: string; strengths: unknown; practiceAreas: unknown; suggestion: string;
      fallbackUsed: boolean; model: string } | null }): FeedbackView {
    if (row.feedback) {
      return {
        status: "READY", summary: row.feedback.summary,
        strengths: row.feedback.strengths as ValidatedFeedback["strengths"],
        practiceAreas: row.feedback.practiceAreas as ValidatedFeedback["practiceAreas"],
        suggestion: row.feedback.suggestion, fallbackUsed: row.feedback.fallbackUsed, model: row.feedback.model,
      };
    }
    return { status: row.feedbackStatus, errorCode: row.feedbackErrorCode,
      ...(row.feedbackStatus === "PROCESSING" || row.feedbackStatus === "PENDING" ? { notice } : {}) };
  }
}
