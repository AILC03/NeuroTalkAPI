import { Router } from "express";
import { z } from "zod";
import type { AuthApi } from "../auth/service.js";
import { requireIdentity } from "../auth/middleware.js";
import { parseInput, uuid } from "../http/validation.js";
import type { ScenarioService } from "./service.js";

export function createScenarioRoutes(service: ScenarioService, auth: AuthApi) {
  const router = Router();
  router.use(requireIdentity(auth));
  router.get("/", async (req, res) => {
    const input = parseInput(z.object({ category: z.enum(["WORK", "ACADEMIC", "DAILY"]).optional(), search: z.string().trim().max(100).optional() }).strict(), req.query);
    res.json(await service.list(input));
  });
  router.get("/:id", async (req, res) => { res.json(await service.get(parseInput(uuid, req.params.id))); });
  return router;
}
