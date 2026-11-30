import "dotenv/config";
import { createApp } from "./app.js";
import { createConversationProvider } from "./conversation/select.js";
import { describeStartupError, parseEnv } from "./config/env.js";
import { createDatabase } from "./db/client.js";
import { AuthService } from "./auth/service.js";
import { ScenarioService } from "./scenarios/service.js";
import { PracticeService } from "./practices/service.js";

try {
  const config = parseEnv(process.env);
  // Se resuelve antes de conectar: un proveedor no implementado no debe arrancar.
  const provider = createConversationProvider(config);
  const db = config.DATABASE_URL ? createDatabase(config.DATABASE_URL) : undefined;
  const auth = db && config.JWT_ACCESS_SECRET ? new AuthService(db, config.JWT_ACCESS_SECRET) : undefined;
  const modules = db ? { scenarios: new ScenarioService(db), practices: new PracticeService(db, provider) } : undefined;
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
