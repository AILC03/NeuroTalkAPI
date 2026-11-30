import type { PrismaClient } from "../generated/prisma/client.js";
import { PURGE_RETENTION_MS } from "../config/limits.js";

export interface PurgeResult {
  sessions: number;
  tokens: number;
}

type Db = Pick<PrismaClient, "authSession" | "authActionToken">;

/**
 * Elimina credenciales que ya no pueden usarse y llevan más de siete días vencidas
 * o revocadas. No toca sesiones ni tokens vigentes.
 */
export async function purgeExpired(db: Db, now = new Date()): Promise<PurgeResult> {
  const cutoff = new Date(now.getTime() - PURGE_RETENTION_MS);
  const [sessions, tokens] = await Promise.all([
    db.authSession.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } }),
    db.authActionToken.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] } }),
  ]);
  return { sessions: sessions.count, tokens: tokens.count };
}
