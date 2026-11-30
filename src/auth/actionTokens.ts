import { randomBytes } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.js";
import { hashToken } from "./security.js";

export type ActionPurpose = "VERIFY_EMAIL" | "RESET_PASSWORD";

/** Token de 32 bytes; el valor en claro solo viaja en el correo. */
export function newActionToken() {
  return randomBytes(32).toString("base64url");
}

type Db = Pick<PrismaClient, "authActionToken">;

/**
 * Emite un token nuevo e invalida los anteriores del mismo propósito.
 * Solo se persiste el hash: una filtración de la tabla no permite usarlos.
 */
export async function issueActionToken(db: Db, userId: string, purpose: ActionPurpose, ttlMs: number, now = new Date()) {
  await db.authActionToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: now } });
  const token = newActionToken();
  await db.authActionToken.create({ data: {
    userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + ttlMs) } });
  return token;
}

/**
 * Consume un token válido y devuelve el usuario. Devuelve `null` si no existe,
 * es de otro propósito, ya se usó, venció o perdió una carrera de consumo.
 */
export async function consumeActionToken(db: Db, purpose: ActionPurpose, rawToken: string, now = new Date()) {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 256) return null;
  const row = await db.authActionToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  if (!row || row.purpose !== purpose || row.usedAt !== null || row.expiresAt.getTime() <= now.getTime()) return null;
  const consumed = await db.authActionToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  return consumed.count === 1 ? row.userId : null;
}
