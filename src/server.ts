import "dotenv/config";
import { createApp } from "./app.js";
import { parseEnv } from "./config/env.js";
import { createDatabase } from "./db/client.js";
import { AuthService } from "./auth/service.js";
import { ScenarioService } from "./scenarios/service.js";
import { PracticeService } from "./practices/service.js";

try {
  const config = parseEnv(process.env);
  const db = config.DATABASE_URL ? createDatabase(config.DATABASE_URL) : undefined;
  const auth = db && config.JWT_ACCESS_SECRET ? new AuthService(db, config.JWT_ACCESS_SECRET) : undefined;
  const modules = db ? { scenarios: new ScenarioService(db), practices: new PracticeService(db) } : undefined;
  const server = createApp(config, auth, modules).listen(config.PORT, "0.0.0.0", () => {
    console.info(JSON.stringify({ event: "server_started", port: config.PORT, mode: "SIMULATED" }));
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
} catch {
  console.error("Configuración de inicio inválida. Revisa las variables documentadas en .env.example.");
  process.exitCode = 1;
}
