import type { Prisma, PracticeSession } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { REPLY_LEASE_MS } from "../config/limits.js";

export const INACTIVITY_MS = 15 * 60 * 1000;
export { REPLY_LEASE_MS };
export const unfinished = ["ACTIVE", "PAUSED", "CLOSING"] as const;
export const pendingReplies = ["PENDING", "PROCESSING"] as const;
export type Tx = Prisma.TransactionClient;

export async function lockPractice(tx: Tx, userId: string, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PracticeSession" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE`;
  if (!rows.length) throw new AppError(404, "NOT_FOUND", "Práctica no encontrada.");
  return tx.practiceSession.findUniqueOrThrow({ where: { id } });
}

export async function endActivity(tx: Tx, id: string, at: Date) {
  await tx.practiceActivity.updateMany({ where: { sessionId: id, endedAt: null }, data: { endedAt: at } });
}

export async function completeClosing(tx: Tx, row: PracticeSession, at: Date) {
  if (row.status === "CLOSING" && !await tx.replyOperation.count({ where: { sessionId: row.id, status: { in: [...pendingReplies] } } })) {
    return tx.practiceSession.update({ where: { id: row.id }, data: { status: "COMPLETED", finishedAt: at, feedbackStatus: "NOT_AVAILABLE" } });
  }
  return row;
}

// Siempre invocar después de bloquear la práctica. No depende de timers en memoria.
export async function normalize(tx: Tx, row: PracticeSession, now: Date) {
  await tx.replyOperation.updateMany({
    where: { sessionId: row.id, status: "PROCESSING", leaseUntil: { lte: now } },
    data: { status: "FAILED", errorCode: "REPLY_TIMEOUT", attemptId: null, leaseUntil: null },
  });
  if (row.status === "ACTIVE" && row.lastInteractionAt.getTime() + INACTIVITY_MS <= now.getTime()) {
    const pausedAt = new Date(row.lastInteractionAt.getTime() + INACTIVITY_MS);
    await endActivity(tx, row.id, pausedAt);
    row = await tx.practiceSession.update({ where: { id: row.id }, data: { status: "PAUSED", pausedAt, pauseReason: "INACTIVITY" } });
  }
  return completeClosing(tx, row, now);
}
