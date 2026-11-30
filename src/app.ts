import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import type { AuthApi } from "./auth/service.js";
import { createAuthRoutes } from "./auth/routes.js";
import type { AppConfig } from "./config/env.js";
import { AppError, errorHandler } from "./http/errors.js";
import type { ScenarioService } from "./scenarios/service.js";
import { createScenarioRoutes } from "./scenarios/routes.js";
import type { PracticeService } from "./practices/service.js";
import { createPracticeRoutes } from "./practices/routes.js";
import type { FeedbackService } from "./feedback/service.js";
import { createFeedbackRoutes } from "./feedback/routes.js";
import type { StatisticsService } from "./statistics/service.js";
import { createStatisticsRoutes } from "./statistics/routes.js";

export function createApp(config: AppConfig, auth?: AuthApi, modules?: {
  scenarios: ScenarioService;
  practices: PracticeService;
  feedback?: FeedbackService | null;
  statistics?: StatisticsService | null;
}) {
  const app = express();
  app.disable("x-powered-by");
  // Solo se confía en el proxy cuando la configuración lo indica explícitamente.
  app.set("trust proxy", config.TRUST_PROXY);
  app.use((_req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader("X-Request-Id", res.locals.requestId);
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(helmet());
  app.use(cors({
    origin(value, callback) {
      if (!value || config.clientOrigins.includes(value)) callback(null, true);
      else callback(new AppError(403, "ORIGIN_NOT_ALLOWED", "Origen no permitido."));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    exposedHeaders: ["X-Request-Id"],
  }));
  app.use(express.json({ limit: "16kb" }));
  app.use(cookieParser());
  // Liveness únicamente: todavía no certifica conexión con PostgreSQL.
  app.get("/api/v1/health", (_req, res) => {
    res.json({ status: "ok", service: "neurotalk-api", mode: config.CONVERSATION_PROVIDER });
  });
  if (auth) app.use("/api/v1", createAuthRoutes(auth, config));
  else app.use(["/api/v1/auth", "/api/v1/users"], (_req, _res, next) => {
    next(new AppError(503, "AUTH_NOT_CONFIGURED", "Configura la base de datos y autenticación del servidor."));
  });
  if (auth && modules) {
    app.use("/api/v1/scenarios", createScenarioRoutes(modules.scenarios, auth));
    app.use("/api/v1/statistics", createStatisticsRoutes(modules.statistics ?? null, auth));
    app.use("/api/v1/practices", createFeedbackRoutes(modules.feedback ?? null, auth));
    app.use("/api/v1/practices", createPracticeRoutes(modules.practices, auth));
  }
  app.use((_req, _res, next) => {
    next(new AppError(404, "NOT_FOUND", "Recurso no encontrado."));
  });
  app.use(errorHandler);
  return app;
}
