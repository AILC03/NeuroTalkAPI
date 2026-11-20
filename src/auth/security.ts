import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { AppError } from "../http/errors.js";

export const ACCESS_SECONDS = 15 * 60;
export const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const issuer = "neurotalk-api";
const audience = "neurotalk-app";

export const passwordSchema = z.string().min(12).refine((value) => Buffer.byteLength(value, "utf8") <= 72);
export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export function hashToken(value: string) { return createHash("sha256").update(value).digest("hex"); }
export function newRefreshToken() { return randomBytes(48).toString("base64url"); }

export function signAccess(userId: string, sessionId: string, secret: string) {
  return jwt.sign({ sid: sessionId }, secret, { algorithm: "HS256", subject: userId, issuer, audience, expiresIn: ACCESS_SECONDS });
}

export function verifyAccess(token: string, secret: string) {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"], issuer, audience });
    const parsed = z.object({ sub: z.uuid(), sid: z.uuid() }).parse(payload);
    return { userId: parsed.sub, sessionId: parsed.sid };
  } catch {
    throw new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente.");
  }
}
