import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { AppConfig } from "../config/env.js";
import { AppError } from "../http/errors.js";
import type { AuthApi } from "./service.js";
import { emailSchema, passwordSchema, REFRESH_MS } from "./security.js";
import { requireIdentity as identityMiddleware } from "./middleware.js";
import { parseInput } from "../http/validation.js";

const name = z.string().trim().min(1).max(80);
const platform = z.enum(["web", "android"]);
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).refine((value) => Buffer.byteLength(value, "utf8") <= 72), platform }).strict();
const cookieName = "neurotalk_refresh";

export function parseBody<T>(schema: z.ZodType<T>, value: unknown): T {
  return parseInput(schema, value);
}

export function createAuthRoutes(auth: AuthApi, config: AppConfig) {
  const router = Router();
  const cookieOptions = { httpOnly: true, secure: config.NODE_ENV === "production", sameSite: config.NODE_ENV === "production" ? "none" as const : "lax" as const, path: "/api/v1/auth" };
  const limited = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, "RATE_LIMITED", "Demasiados intentos. Intenta más tarde.")),
  });
  const requireIdentity = identityMiddleware(auth);
  function requireWebOrigin(req: Request) {
    if (!req.headers.origin || !config.clientOrigins.includes(req.headers.origin) || req.headers["x-csrf-token"] !== "1") {
      throw new AppError(403, "CSRF_REJECTED", "Origen o encabezado de seguridad inválido.");
    }
  }
  function sendTokens(res: Response, tokens: { accessToken: string; expiresIn: number; refreshToken: string }, web: boolean) {
    if (web) {
      res.cookie(cookieName, tokens.refreshToken, { ...cookieOptions, maxAge: REFRESH_MS });
      res.json({ accessToken: tokens.accessToken, expiresIn: tokens.expiresIn });
    } else res.json(tokens);
  }
  router.post("/auth/register", limited, async (req, res) => {
    const input = parseBody(z.object({ displayName: name, email: emailSchema, password: passwordSchema }).strict(), req.body);
    res.status(201).json({ user: await auth.register(input) });
  });
  router.post("/auth/login", limited, async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    if (input.platform === "web") requireWebOrigin(req);
    const { user, ...tokens } = await auth.login(input.email, input.password);
    if (input.platform === "web") {
      res.cookie(cookieName, tokens.refreshToken, { ...cookieOptions, maxAge: REFRESH_MS });
      res.json({ user, accessToken: tokens.accessToken, expiresIn: tokens.expiresIn });
    } else res.json({ user, ...tokens });
  });
  router.post("/auth/refresh", limited, async (req, res) => {
    const input = parseBody(z.object({ platform, refreshToken: z.string().min(32).max(256).optional() }).strict(), req.body);
    const web = input.platform === "web";
    if (web) requireWebOrigin(req);
    const token = web ? req.cookies?.[cookieName] : input.refreshToken;
    if (typeof token !== "string" || token.length < 32 || token.length > 256) {
      throw new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente.");
    }
    sendTokens(res, await auth.refresh(token), web);
  });
  router.post("/auth/logout", requireIdentity, async (_req, res) => {
    const { userId, sessionId } = res.locals.identity;
    await auth.logout(sessionId, userId);
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  router.get("/users/me", requireIdentity, async (_req, res) => {
    res.json(await auth.me(res.locals.identity.userId));
  });
  router.patch("/users/me", requireIdentity, async (req, res) => {
    const input = parseBody(z.object({ displayName: name.optional(), timeZone: z.string().max(64).refine((value) => {
      try { new Intl.DateTimeFormat("es", { timeZone: value }); return true; } catch { return false; }
    }).optional() }).strict().refine((value) => Object.keys(value).length > 0), req.body);
    res.json(await auth.updateProfile(res.locals.identity.userId, input));
  });
  router.delete("/users/me", limited, requireIdentity, async (req, res) => {
    const input = parseBody(z.object({ password: passwordSchema }).strict(), req.body);
    await auth.deleteAccount(res.locals.identity.userId, input.password);
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  return router;
}
