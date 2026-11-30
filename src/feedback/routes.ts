import { Router } from "express";
import type { AuthApi } from "../auth/service.js";
import { requireIdentity } from "../auth/middleware.js";
import { AppError } from "../http/errors.js";
import { parseInput, uuid } from "../http/validation.js";
import type { FeedbackService } from "./service.js";

/**
 * Rutas de retroalimentación montadas bajo `/api/v1/practices`.
 * La generación es manual: solo se llama al proveedor cuando el usuario la solicita.
 */
export function createFeedbackRoutes(service: FeedbackService | null, auth: AuthApi) {
  const router = Router({ mergeParams: true });
  router.use(requireIdentity(auth));

  function requireService() {
    // Sin proveedor real no se inventa feedback; el resultado explica el estado.
    if (!service) throw new AppError(503, "FEEDBACK_NOT_CONFIGURED", "La retroalimentación no está configurada en este servidor.");
    return service;
  }

  const respond = (status: string) => (status === "READY" || status === "INSUFFICIENT" ? 200 : 202);

  router.post("/:id/feedback", async (req, res) => {
    const result = await requireService().request(res.locals.identity.userId, parseInput(uuid, req.params.id));
    res.status(respond(result.status)).json(result);
  });

  router.post("/:id/feedback/retry", async (req, res) => {
    const result = await requireService().request(res.locals.identity.userId, parseInput(uuid, req.params.id), { retry: true });
    res.status(respond(result.status)).json(result);
  });

  return router;
}
