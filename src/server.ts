import "dotenv/config";
import { createApp } from "./app.js";
import { createConversationProvider } from "./conversation/select.js";
import { GeminiFeedbackProvider } from "./feedback/gemini.js";
import { FeedbackService } from "./feedback/service.js";
import { StatisticsService } from "./statistics/service.js";
import { describeStartupError, parseEnv } from "./config/env.js";
import { createDatabase } from "./db/client.js";
import { AuthService } from "./auth/service.js";
import { BrevoEmailSender } from "./email/brevo.js";
import { ScenarioService } from "./scenarios/service.js";
import { PracticeService } from "./practices/service.js";

try {
  const config = parseEnv(process.env);
  // Se resuelve antes de conectar: un proveedor no implementado no debe arrancar.
  const provider = createConversationProvider(config);
  const db = config.DATABASE_URL ? createDatabase(config.DATABASE_URL) : undefined;
  // El correo se compone solo con las tres variables; sin ellas los endpoints dan 503.
  const email = config.emailConfigured && config.BREVO_API_KEY && config.EMAIL_FROM_ADDRESS && config.APP_WEB_URL
    ? { sender: new BrevoEmailSender({ apiKey: config.BREVO_API_KEY, fromAddress: config.EMAIL_FROM_ADDRESS,
      fromName: config.EMAIL_FROM_NAME }), appUrl: config.APP_WEB_URL }
    : undefined;
  const auth = db && config.JWT_ACCESS_SECRET ? new AuthService(db, config.JWT_ACCESS_SECRET, email) : undefined;
  // Sin proveedor real no se genera feedback: el resultado explica NOT_AVAILABLE.
  const feedbackProvider = config.CONVERSATION_PROVIDER === "GEMINI" && config.GEMINI_API_KEY && config.GEMINI_MODEL
    ? new GeminiFeedbackProvider({ apiKey: config.GEMINI_API_KEY, model: config.GEMINI_MODEL, timeoutMs: config.GEMINI_TIMEOUT_MS })
    : null;
  const feedback = db ? new FeedbackService(db, feedbackProvider) : undefined;
  const statistics = db ? new StatisticsService(db) : undefined;
  const modules = db ? { scenarios: new ScenarioService(db), practices: new PracticeService(db, provider), feedback, statistics } : undefined;
  const server = createApp(config, auth, modules).listen(config.PORT, "0.0.0.0", () => {
    console.info(JSON.stringify({ event: "server_started", port: config.PORT, mode: config.CONVERSATION_PROVIDER }));
  });
  server.on("error", () => {
    console.error("No se pudo iniciar el servidor. Revisa el puerto y los permisos.");
    process.exitCode = 1;
  });
  const shutdown = () => {
    server.close(() => { void db?.$disconnect(); process.exitCode = 0; });
    setTimeout(() => { server.closeAllConnections(); }, 10_000).unref();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
} catch (error) {
  console.error(describeStartupError(error));
  process.exitCode = 1;
}
