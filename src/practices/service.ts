import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { parseInput } from "../http/validation.js";
import { canonical, configurationSchema, parseCustomContext, snapshotSchema } from "../scenarios/configuration.js";
import { SimulatedProvider, ProviderError, type ConversationProvider } from "../conversation/provider.js";
import { completeClosing, endActivity, lockPractice, normalize, pendingReplies, REPLY_LEASE_MS, unfinished, type Tx } from "./state.js";
import { CONSECUTIVE_FALLBACK_LIMIT, PROMPT_HISTORY_LIMIT } from "../config/limits.js";
import { parseRange } from "../statistics/time.js";
import { hasActiveAiConsent } from "../auth/consents.js";
import type { ProviderFailure } from "../conversation/provider.js";

const viewInclude = { activities: true, _count: { select: { messages: true } },
  feedback: { select: { id: true } },
  replyOperations: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, errorCode: true, provider: true, fallbackReason: true } } } satisfies Prisma.PracticeSessionInclude;
type PracticeView = Prisma.PracticeSessionGetPayload<{ include: typeof viewInclude }>;
type CreateInput = { clientRequestId: string; scenarioId: string; difficulty: "EASY" | "MEDIUM" | "HARD"; customContext: Record<string, string> };
export type ListInput = { scope?: "unfinished"; status?: "ACTIVE" | "PAUSED" | "CLOSING" | "COMPLETED"; difficulty?: "EASY" | "MEDIUM" | "HARD"; scenarioId?: string;
  provider?: "SIMULATED" | "GEMINI"; from?: string; to?: string; limit: number; cursor?: string };

function conflict(code: string, message: string): never { throw new AppError(409, code, message); }

export class PracticeService {
  constructor(private readonly db: PrismaClient, private readonly provider: ConversationProvider = new SimulatedProvider(), private readonly clock: () => Date = () => new Date()) {}

  /** Proveedor efectivo: un proveedor sin nombre declarado se considera simulado. */
  private get providerName() { return this.provider.name ?? "SIMULATED"; }

  /** Genera con un proveedor concreto sin propagar detalles del fallo. */
  private async generateWith(provider: ConversationProvider, input: Parameters<ConversationProvider["generate"]>[0]) {
    try {
      const generated = await provider.generate(input);
      const text = generated.trim();
      return text.length ? text : undefined;
    } catch {
      return undefined;
    }
  }

  private readonly fallback = new SimulatedProvider();

  private dto(row: PracticeView) {
    const snapshot = snapshotSchema.parse(row.scenarioSnapshot);
    const now = this.clock().getTime();
    const seconds = Math.floor(row.activities.reduce((sum, interval) => sum + Math.max(0, (interval.endedAt?.getTime() ?? Math.min(now, row.lastInteractionAt.getTime() + 15 * 60_000)) - interval.startedAt.getTime()), 0) / 1000);
    return { id: row.id, scenarioId: snapshot.scenarioId, scenarioTitle: snapshot.title, category: snapshot.category, aiRole: snapshot.aiRole,
      difficulty: row.difficulty, provider: row.provider, providerModel: row.providerModel, status: row.status, customContext: row.customContext,
      userMessageCount: row.userMessageCount, messageCount: row._count.messages, remainingUserMessages: 30 - row.userMessageCount,
      limitWarning: row.userMessageCount >= 25, practiceDurationSeconds: seconds, feedbackStatus: row.feedbackStatus,
      fallbackMode: row.fallbackMode, hasFeedback: row.feedback !== null,
      latestReply: row.replyOperations[0] ?? null,
      startedAt: row.startedAt, pausedAt: row.pausedAt, finishedAt: row.finishedAt, pauseReason: row.pauseReason, finishReason: row.finishReason };
  }

  private async view(tx: Tx, id: string) { return this.dto(await tx.practiceSession.findUniqueOrThrow({ where: { id }, include: viewInclude })); }

  async get(userId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      await normalize(tx, await lockPractice(tx, userId, id), this.clock());
      return this.view(tx, id);
    });
  }

  async create(userId: string, input: CreateInput) {
    const result = await this.db.$transaction(async (tx) => {
      const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      if (!users.length) throw new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente.");
      // El modo real exige consentimiento vigente de procesamiento con IA.
      if (this.providerName !== "SIMULATED" && !await hasActiveAiConsent(tx, userId)) {
        throw new AppError(403, "AI_CONSENT_REQUIRED", "Acepta el procesamiento con IA en tu perfil para practicar con el modelo real.");
      }
      const existing = await tx.practiceSession.findUnique({ where: { userId_clientRequestId: { userId, clientRequestId: input.clientRequestId } } });
      if (existing) {
        const snapshot = snapshotSchema.parse(existing.scenarioSnapshot);
        const context = parseCustomContext(snapshot.configuration, input.customContext);
        if (snapshot.scenarioId !== input.scenarioId || existing.difficulty !== input.difficulty || canonical(context) !== canonical(existing.customContext)) {
          conflict("IDEMPOTENCY_CONFLICT", "La clave ya se utilizó con otra configuración.");
        }
        const initial = await tx.replyOperation.findFirst({ where: { sessionId: existing.id, sourceMessageId: null } });
        return { id: existing.id, created: false, initialId: initial?.id };
      }
      const count = await tx.practiceSession.count({ where: { userId, status: { in: [...unfinished] } } });
      if (count >= 5) conflict("PRACTICE_LIMIT_REACHED", "Finaliza o elimina una práctica para continuar.");
      const version = await tx.scenarioVersion.findFirst({ where: { scenarioId: input.scenarioId, scenario: { isActive: true } }, orderBy: { version: "desc" } });
      if (!version) throw new AppError(404, "NOT_FOUND", "Escenario no disponible.");
      const configuration = configurationSchema.parse(version.configuration);
      const customContext = parseCustomContext(configuration, input.customContext);
      const snapshot = snapshotSchema.parse({ scenarioId: version.scenarioId, scenarioVersionId: version.id, version: version.version,
        title: version.title, category: version.category, aiRole: version.aiRole, objective: version.objective,
        initiator: version.initiator, context: version.context, configuration });
      const now = this.clock();
      const practice = await tx.practiceSession.create({ data: { userId, scenarioVersionId: version.id, clientRequestId: input.clientRequestId,
        scenarioSnapshot: snapshot, customContext, difficulty: input.difficulty, provider: this.providerName,
        providerModel: this.providerName === "SIMULATED" ? null : this.provider.model ?? null,
        feedbackStatus: "NOT_AVAILABLE",
        startedAt: now, lastInteractionAt: now, activities: { create: { startedAt: now } } } });
      const initial = snapshot.initiator === "ASSISTANT" ? await tx.replyOperation.create({ data: { sessionId: practice.id } }) : null;
      return { id: practice.id, created: true, initialId: initial?.id };
    });
    if (result.initialId) await this.processReply(userId, result.id, result.initialId);
    return { created: result.created, practice: await this.get(userId, result.id) };
  }

  async list(userId: string, input: ListInput) {
    const stale = await this.db.practiceSession.findMany({ where: { userId, status: { in: ["ACTIVE", "CLOSING"] } }, select: { id: true } });
    for (const row of stale) await this.get(userId, row.id);
    let after: { id: string; startedAt: string } | undefined;
    if (input.cursor) {
      try { after = z.object({ id: z.uuid(), startedAt: z.iso.datetime() }).strict().parse(JSON.parse(Buffer.from(input.cursor, "base64url").toString())); }
      catch { throw new AppError(400, "INVALID_CURSOR", "Cursor inválido."); }
    }
    // El rango se interpreta en la zona horaria del perfil, no en UTC.
    let range: { from: Date; to: Date } | undefined;
    if (input.from || input.to) {
      const profile = await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } });
      range = parseRange({ from: input.from, to: input.to, timeZone: profile.timeZone });
    }
    const rows = await this.db.practiceSession.findMany({ where: {
      userId, status: input.scope === "unfinished" ? { in: [...unfinished] } : input.status,
      difficulty: input.difficulty, provider: input.provider,
      ...(range ? { startedAt: { gte: range.from, lt: range.to } } : {}),
      ...(input.scenarioId ? { scenarioVersion: { scenarioId: input.scenarioId } } : {}),
      ...(after ? { OR: [{ startedAt: { lt: new Date(after.startedAt) } }, { startedAt: new Date(after.startedAt), id: { lt: after.id } }] } : {}),
    }, orderBy: [{ startedAt: "desc" }, { id: "desc" }], take: input.limit + 1, include: viewInclude });
    const page = rows.slice(0, input.limit);
    const last = page.at(-1);
    return { items: page.map((row) => this.dto(row)), nextCursor: rows.length > input.limit && last
      ? Buffer.from(JSON.stringify({ id: last.id, startedAt: last.startedAt.toISOString() })).toString("base64url") : null };
  }

  async messages(userId: string, id: string, limit: number, cursor?: number) {
    await this.get(userId, id);
    const rows = await this.db.message.findMany({ where: { sessionId: id, sequence: { gt: cursor ?? 0 } }, orderBy: { sequence: "asc" }, take: limit + 1,
      select: { id: true, role: true, content: true, sequence: true, clientMessageId: true, createdAt: true,
        replyOperation: { select: { provider: true, fallbackReason: true } } } });
    const items = rows.slice(0, limit).map((row) => ({
      ...row,
      replyOperation: undefined,
      // Origen de la respuesta: nulo en mensajes del usuario.
      provider: row.replyOperation?.provider ?? null,
      fallbackReason: row.replyOperation?.fallbackReason ?? null,
    }));
    return { items, nextCursor: rows.length > limit ? String(items.at(-1)!.sequence) : null };
  }

  async send(userId: string, id: string, input: { clientMessageId: string; content: string }) {
    // Confirmar normalización por separado aunque después se rechace el envío.
    await this.get(userId, id);
    const result = await this.db.$transaction(async (tx) => {
      const row = await normalize(tx, await lockPractice(tx, userId, id), this.clock());
      const previous = await tx.message.findUnique({ where: { sessionId_clientMessageId: { sessionId: id, clientMessageId: input.clientMessageId } }, include: { sourcedOperation: true } });
      if (previous) {
        if (previous.content !== input.content) conflict("IDEMPOTENCY_CONFLICT", "La clave ya se utilizó con otro mensaje.");
        return { message: this.publicMessage(previous), operationId: previous.sourcedOperation!.id };
      }
      if (row.status === "PAUSED") conflict("PRACTICE_PAUSED", "Reanuda la práctica antes de enviar.");
      if (row.status !== "ACTIVE") conflict("PRACTICE_CLOSED", "La práctica ya está cerrada.");
      if (await tx.replyOperation.count({ where: { sessionId: id, status: { in: [...pendingReplies] } } })) conflict("REPLY_PENDING", "Espera la respuesta pendiente.");
      if (row.userMessageCount >= 30) conflict("MESSAGE_LIMIT_REACHED", "Se alcanzó el límite de mensajes.");
      const max = await tx.message.aggregate({ where: { sessionId: id }, _max: { sequence: true } });
      const message = await tx.message.create({ data: { sessionId: id, role: "USER", content: input.content,
        clientMessageId: input.clientMessageId, sequence: (max._max.sequence ?? 0) + 1, createdAt: this.clock() } });
      const operation = await tx.replyOperation.create({ data: { sessionId: id, sourceMessageId: message.id } });
      const atLimit = row.userMessageCount + 1 === 30;
      const now = this.clock();
      await tx.practiceSession.update({ where: { id }, data: { userMessageCount: { increment: 1 }, lastInteractionAt: now,
        ...(atLimit ? { status: "CLOSING", closingRequestedAt: now, finishReason: "MESSAGE_LIMIT" } : {}) } });
      if (atLimit) await endActivity(tx, id, now);
      return { message: this.publicMessage(message), operationId: operation.id };
    });
    await this.processReply(userId, id, result.operationId);
    return { message: result.message, replyOperationId: result.operationId, practice: await this.get(userId, id) };
  }

  private publicMessage(row: { id: string; role: string; content: string; sequence: number; createdAt: Date }) {
    return { id: row.id, role: row.role, content: row.content, sequence: row.sequence, createdAt: row.createdAt };
  }

  async processReply(userId: string, id: string, operationId: string) {
    const claim = await this.db.$transaction(async (tx) => {
      const now = this.clock();
      const row = await normalize(tx, await lockPractice(tx, userId, id), now);
      const op = await tx.replyOperation.findFirst({ where: { id: operationId, sessionId: id }, include: { sourceMessage: true } });
      if (!op) throw new AppError(404, "NOT_FOUND", "Respuesta no encontrada.");
      if (op.status !== "PENDING" || row.status === "COMPLETED") return null;
      const attemptId = randomUUID();
      await tx.replyOperation.update({ where: { id: op.id }, data: { status: "PROCESSING", attemptId, leaseUntil: new Date(now.getTime() + REPLY_LEASE_MS), attemptCount: { increment: 1 }, errorCode: null } });
      const turn = op.sourceMessage ? await tx.message.count({ where: { sessionId: id, role: "USER", sequence: { lte: op.sourceMessage.sequence } } }) : 0;
      // Ventana de turnos: el mensaje que origina la respuesta queda incluido al final.
      const recent = await tx.message.findMany({
        where: { sessionId: id, ...(op.sourceMessage ? { sequence: { lte: op.sourceMessage.sequence } } : { sequence: { lt: 0 } }) },
        orderBy: { sequence: "desc" }, take: PROMPT_HISTORY_LIMIT, select: { role: true, content: true },
      });
      return { attemptId, snapshot: snapshotSchema.parse(row.scenarioSnapshot), customContext: z.record(z.string(), z.string()).parse(row.customContext),
        difficulty: row.difficulty, userTurn: turn, sourceText: op.sourceMessage?.content ?? null,
        history: recent.reverse(), fallbackMode: row.fallbackMode };
    });
    if (!claim) return;

    let content: string | undefined;
    let usedProvider: "SIMULATED" | "GEMINI" = this.providerName;
    let fallbackReason: ProviderFailure | "DEGRADED" | null = null;
    let failureCode: string | null = null;

    if (this.providerName === "SIMULATED") {
      content = await this.generateWith(this.provider, claim);
    } else if (claim.fallbackMode) {
      // Práctica ya degradada: no se vuelve a gastar cuota en esta sesión.
      usedProvider = "SIMULATED";
      fallbackReason = "DEGRADED";
      content = await this.generateWith(this.fallback, claim);
    } else {
      try {
        content = (await this.provider.generate(claim)).trim();
      } catch (error) {
        const reason = error instanceof ProviderError ? error.reason : "ERROR";
        if (reason === "BLOCKED") {
          // El bloqueo por políticas del proveedor no se sustituye por el simulador.
          failureCode = "BLOCKED";
        } else {
          usedProvider = "SIMULATED";
          fallbackReason = reason;
          content = await this.generateWith(this.fallback, claim);
        }
      }
    }

    await this.db.$transaction(async (tx) => {
      // Borrado durante generación: no recrear ni devolver datos tardíos.
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PracticeSession" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
      if (!rows.length) return;
      const row = await normalize(tx, await tx.practiceSession.findUniqueOrThrow({ where: { id } }), this.clock());
      const op = await tx.replyOperation.findFirst({ where: { id: operationId, sessionId: id, status: "PROCESSING", attemptId: claim.attemptId } });
      if (!op) return;
      if (content) {
        const max = await tx.message.aggregate({ where: { sessionId: id }, _max: { sequence: true } });
        await tx.message.create({ data: { sessionId: id, role: "ASSISTANT", content, replyOperationId: op.id,
          sequence: (max._max.sequence ?? 0) + 1, createdAt: this.clock() } });
      }
      await tx.replyOperation.update({ where: { id: op.id }, data: {
        status: content ? "READY" : "FAILED", attemptId: null, leaseUntil: null,
        errorCode: content ? null : failureCode ?? "PROVIDER_FAILED",
        provider: content ? usedProvider : null,
        model: content && usedProvider !== "SIMULATED" ? this.provider.model ?? null : null,
        fallbackReason: content ? fallbackReason : null,
        promptVersion: usedProvider === "SIMULATED" ? "simulated-1" : "gemini-1",
      } });
      if (content && row.status === "ACTIVE") await tx.practiceSession.update({ where: { id }, data: { lastInteractionAt: this.clock() } });
      if (content && usedProvider === "SIMULATED" && !row.fallbackMode) {
        const recent = await tx.replyOperation.findMany({ where: { sessionId: id, status: "READY" },
          orderBy: { createdAt: "desc" }, take: CONSECUTIVE_FALLBACK_LIMIT, select: { fallbackReason: true } });
        if (recent.length === CONSECUTIVE_FALLBACK_LIMIT && recent.every((item) => item.fallbackReason !== null)) {
          await tx.practiceSession.update({ where: { id }, data: { fallbackMode: true, fallbackAt: this.clock() } });
        }
      }
      await completeClosing(tx, row, this.clock());
    });
  }

  async reply(userId: string, id: string, operationId: string) {
    await this.get(userId, id);
    await this.processReply(userId, id, operationId);
    const op = await this.db.replyOperation.findFirst({ where: { id: operationId, sessionId: id, session: { userId } }, include: { generatedReply: true } });
    if (!op) throw new AppError(404, "NOT_FOUND", "Respuesta no encontrada.");
    return { id: op.id, status: op.status, errorCode: op.errorCode, provider: op.provider, fallbackReason: op.fallbackReason,
      message: op.generatedReply ? this.publicMessage(op.generatedReply) : null };
  }

  async retry(userId: string, id: string, operationId: string) {
    await this.db.$transaction(async (tx) => {
      const row = await normalize(tx, await lockPractice(tx, userId, id), this.clock());
      const op = await tx.replyOperation.findFirst({ where: { id: operationId, sessionId: id } });
      if (!op) throw new AppError(404, "NOT_FOUND", "Respuesta no encontrada.");
      if (op.status === "READY") return;
      if (row.status !== "ACTIVE" && row.status !== "PAUSED") conflict("PRACTICE_CLOSED", "No se pueden agregar respuestas a una práctica finalizada.");
      if (op.status !== "FAILED" || await tx.replyOperation.count({ where: { sessionId: id, status: { in: [...pendingReplies] } } })) conflict("REPLY_PENDING", "Ya existe una respuesta pendiente.");
      // No insertar una respuesta antigua después de haber aceptado otro turno.
      const latest = await tx.message.findFirst({ where: { sessionId: id, role: "USER" }, orderBy: { sequence: "desc" } });
      if (op.sourceMessageId !== (latest?.id ?? null)) conflict("REPLY_SUPERSEDED", "La conversación ya continuó con otro mensaje.");
      await tx.replyOperation.update({ where: { id: op.id }, data: { status: "PENDING", errorCode: null, attemptId: null, leaseUntil: null } });
    });
    return this.reply(userId, id, operationId);
  }

  async pause(userId: string, id: string, reason: "USER_REQUEST" | "LEFT_CHAT") {
    await this.db.$transaction(async (tx) => {
      const now = this.clock();
      const row = await normalize(tx, await lockPractice(tx, userId, id), now);
      if (row.status === "PAUSED") return;
      if (row.status !== "ACTIVE") conflict("PRACTICE_CLOSED", "La práctica ya está cerrada.");
      await endActivity(tx, id, now);
      await tx.practiceSession.update({ where: { id }, data: { status: "PAUSED", pausedAt: now, pauseReason: reason } });
    });
    return this.get(userId, id);
  }

  async resume(userId: string, id: string) {
    await this.db.$transaction(async (tx) => {
      const now = this.clock();
      const row = await normalize(tx, await lockPractice(tx, userId, id), now);
      if (row.status === "ACTIVE") return;
      if (row.status !== "PAUSED") conflict("PRACTICE_CLOSED", "La práctica ya está cerrada.");
      await tx.practiceSession.update({ where: { id }, data: { status: "ACTIVE", pausedAt: null, pauseReason: null, lastInteractionAt: now } });
      await tx.practiceActivity.create({ data: { sessionId: id, startedAt: now } });
    });
    return this.get(userId, id);
  }

  async finish(userId: string, id: string) {
    await this.db.$transaction(async (tx) => {
      const now = this.clock();
      const row = await normalize(tx, await lockPractice(tx, userId, id), now);
      if (row.status === "COMPLETED" || row.status === "CLOSING") return;
      const pending = await tx.replyOperation.count({ where: { sessionId: id, status: { in: [...pendingReplies] } } });
      await endActivity(tx, id, now);
      await tx.practiceSession.update({ where: { id }, data: { status: pending ? "CLOSING" : "COMPLETED", closingRequestedAt: now,
        finishReason: "USER_REQUEST", finishedAt: pending ? null : now, feedbackStatus: "NOT_AVAILABLE" } });
    });
    return this.get(userId, id);
  }

  async remove(userId: string, id: string) {
    await this.db.$transaction(async (tx) => {
      await lockPractice(tx, userId, id);
      await tx.practiceSession.delete({ where: { id } });
    });
  }

  async result(userId: string, id: string) {
    const practice = await this.get(userId, id);
    const stored = await this.db.feedback.findUnique({ where: { sessionId: id } });
    if (stored) {
      return { practice, feedback: {
        summary: stored.summary, strengths: stored.strengths, practiceAreas: stored.practiceAreas,
        suggestion: stored.suggestion, fallbackUsed: stored.fallbackUsed, model: stored.model,
        rubricVersion: stored.rubricVersion,
      } };
    }
    const notice = practice.feedbackStatus === "INSUFFICIENT"
      ? "La práctica no tiene participación suficiente para una retroalimentación."
      : practice.feedbackStatus === "NOT_AVAILABLE"
        ? "La retroalimentación no está disponible para prácticas simuladas."
        : practice.feedbackStatus === "FAILED"
          ? "La retroalimentación no pudo generarse. Puedes reintentarla."
          : practice.feedbackStatus === "PROCESSING" || practice.feedbackStatus === "PENDING"
            ? "La retroalimentación se está generando."
            : "Puedes solicitar retroalimentación de esta práctica.";
    return { practice, feedback: null, notice };
  }
}
