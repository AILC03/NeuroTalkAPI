import { Router } from "express";
import { z } from "zod";
import type { AuthApi } from "../auth/service.js";
import { requireIdentity } from "../auth/middleware.js";
import { AppError } from "../http/errors.js";
import { parseInput } from "../http/validation.js";
import type { StatisticsService } from "./service.js";

/**
 * Estadísticas propias. El proveedor es obligatorio para no mezclar prácticas
 * simuladas y reales en la misma respuesta.
 */
export function createStatisticsRoutes(service: StatisticsService | null, auth: AuthApi) {
  const router = Router();
  router.use(requireIdentity(auth));

  router.get("/", async (req, res) => {
    if (!service) throw new AppError(503, "STATISTICS_NOT_CONFIGURED", "Las estadísticas no están configuradas en este servidor.");
    const input = parseInput(z.object({
      provider: z.enum(["SIMULATED", "GEMINI"]),
      from: z.string().max(40).optional(),
      to: z.string().max(40).optional(),
    }).strict(), req.query);
    res.json(await service.get(res.locals.identity.userId, input));
  });

  return router;
}
