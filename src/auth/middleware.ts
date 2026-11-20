import type { RequestHandler } from "express";
import type { AuthApi } from "./service.js";
import { AppError } from "../http/errors.js";

export function requireIdentity(auth: AuthApi): RequestHandler {
  return async (req, res, next) => {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "");
    if (!match?.[1]) throw new AppError(401, "UNAUTHENTICATED", "Inicia sesión nuevamente.");
    res.locals.identity = await auth.authenticate(match[1]);
    next();
  };
}
