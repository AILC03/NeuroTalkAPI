import type { Prisma, PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { PRIVACY_POLICY_VERSION } from "../config/limits.js";

export const CONSENT_TYPES = ["PRIVACY_NOTICE", "AI_PROCESSING", "ADULT_DECLARATION"] as const;
export type ConsentType = typeof CONSENT_TYPES[number];

export interface Acceptances {
  privacyNotice: boolean;
  aiProcessing: boolean;
  adultDeclaration: boolean;
}

const mapping: Array<{ key: keyof Acceptances; type: ConsentType }> = [
  { key: "privacyNotice", type: "PRIVACY_NOTICE" },
  { key: "aiProcessing", type: "AI_PROCESSING" },
  { key: "adultDeclaration", type: "ADULT_DECLARATION" },
];

/**
 * Registro solo se acepta con los tres consentimientos explícitos.
 * No se asumen aceptaciones implícitas.
 */
export function assertAcceptances(acceptances: Acceptances | undefined) {
  const complete = acceptances && mapping.every(({ key }) => acceptances[key] === true);
  if (!complete) {
    throw new AppError(400, "CONSENT_REQUIRED", "Debes aceptar el aviso de privacidad, el procesamiento con IA y declarar que eres mayor de edad.");
  }
}

export async function recordConsents(tx: Prisma.TransactionClient, userId: string, version = PRIVACY_POLICY_VERSION, now = new Date()) {
  await tx.userConsent.createMany({ data: mapping.map(({ type }) => ({ userId, type, policyVersion: version, acceptedAt: now })) });
}

export function listConsents(db: Pick<PrismaClient, "userConsent">, userId: string) {
  return db.userConsent.findMany({ where: { userId }, orderBy: { type: "asc" },
    select: { type: true, policyVersion: true, acceptedAt: true, revokedAt: true } });
}

/** ¿Existe consentimiento vigente de procesamiento con IA? */
export async function hasActiveAiConsent(db: Pick<PrismaClient, "userConsent">, userId: string) {
  const active = await db.userConsent.count({ where: { userId, type: "AI_PROCESSING", revokedAt: null } });
  return active > 0;
}

export async function revokeConsent(db: Pick<PrismaClient, "userConsent">, userId: string, type: ConsentType, now = new Date()) {
  const result = await db.userConsent.updateMany({ where: { userId, type, revokedAt: null }, data: { revokedAt: now } });
  return result.count > 0;
}
