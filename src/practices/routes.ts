import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { AuthApi } from "../auth/service.js";
import { requireIdentity } from "../auth/middleware.js";
import { AppError } from "../http/errors.js";
import { difficulty, pageLimit, parseInput, uuid } from "../http/validation.js";
import type { PracticeService } from "./service.js";

export const messageInput = z.object({ clientMessageId: uuid, content: z.string().trim().min(1)
  .refine((value) => Array.from(value).length <= 2000) }).strict();

export function createPracticeRoutes(service: PracticeService, auth: AuthApi) {
  const router = Router();
  router.use(requireIdentity(auth));
  const sendLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, "RATE_LIMITED", "Demasiados envíos. Espera un momento.")) });
  router.post("/", async (req, res) => {
    const input = parseInput(z.object({ clientRequestId: uuid, scenarioId: uuid, difficulty,
      customContext: z.record(z.string(), z.string()).default({}) }).strict(), req.body);
    const result = await service.create(res.locals.identity.userId, input);
    res.status(result.created ? 201 : 200).json(result.practice);
  });
  router.get("/", async (req, res) => {
    const input = parseInput(z.object({ scope: z.literal("unfinished").optional(),
      status: z.enum(["ACTIVE", "PAUSED", "CLOSING", "COMPLETED"]).optional(), difficulty: difficulty.optional(), scenarioId: uuid.optional(),
      provider: z.enum(["SIMULATED", "GEMINI"]).optional(),
      from: z.string().max(40).optional(), to: z.string().max(40).optional(),
      limit: pageLimit, cursor: z.string().max(512).optional() }).strict()
      .refine((value) => !(value.scope && value.status)), req.query);
    res.json(await service.list(res.locals.identity.userId, input));
  });
  router.get("/:id", async (req, res) => { res.json(await service.get(res.locals.identity.userId, parseInput(uuid, req.params.id))); });
  router.get("/:id/messages", async (req, res) => {
    const id = parseInput(uuid, req.params.id);
    const input = parseInput(z.object({ limit: pageLimit, cursor: z.coerce.number().int().min(0).optional() }).strict(), req.query);
    res.json(await service.messages(res.locals.identity.userId, id, input.limit, input.cursor));
  });
  router.post("/:id/messages", sendLimit, async (req, res) => {
    res.status(202).json(await service.send(res.locals.identity.userId, parseInput(uuid, req.params.id), parseInput(messageInput, req.body)));
  });
  router.get("/:id/replies/:operationId", async (req, res) => {
    res.json(await service.reply(res.locals.identity.userId, parseInput(uuid, req.params.id), parseInput(uuid, req.params.operationId)));
  });
  router.post("/:id/replies/:operationId/retry", sendLimit, async (req, res) => {
    res.status(202).json(await service.retry(res.locals.identity.userId, parseInput(uuid, req.params.id), parseInput(uuid, req.params.operationId)));
  });
  router.post("/:id/pause", async (req, res) => {
    const input = parseInput(z.object({ reason: z.enum(["USER_REQUEST", "LEFT_CHAT"]).default("USER_REQUEST") }).strict(), req.body ?? {});
    res.json(await service.pause(res.locals.identity.userId, parseInput(uuid, req.params.id), input.reason));
  });
  router.post("/:id/resume", async (req, res) => { res.json(await service.resume(res.locals.identity.userId, parseInput(uuid, req.params.id))); });
  router.post("/:id/finish", async (req, res) => {
    const practice = await service.finish(res.locals.identity.userId, parseInput(uuid, req.params.id));
    res.status(practice.status === "CLOSING" ? 202 : 200).json(practice);
  });
  router.get("/:id/result", async (req, res) => { res.json(await service.result(res.locals.identity.userId, parseInput(uuid, req.params.id))); });
  router.delete("/:id", async (req, res) => { await service.remove(res.locals.identity.userId, parseInput(uuid, req.params.id)); res.status(204).end(); });
  return router;
}
