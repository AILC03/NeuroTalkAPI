import "dotenv/config";
import { randomBytes } from "node:crypto";
import { createDatabase } from "../src/db/client.js";
import { seedScenarios } from "../src/scenarios/seed.js";

const connection = process.env.TEST_DATABASE_URL;
if (!connection) throw new Error("Configura TEST_DATABASE_URL para las pruebas web aisladas.");
const url = new URL(connection);
if (!/_test$/i.test(url.pathname) || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("E2E exige una base local dedicada con sufijo _test.");
if (process.env.DATABASE_URL) {
  const dev = new URL(process.env.DATABASE_URL);
  if (url.pathname === dev.pathname && (url.port || "5432") === (dev.port || "5432") && url.hostname === dev.hostname) throw new Error("E2E no puede utilizar la base de desarrollo.");
}
process.env.DATABASE_URL = connection;
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString("base64url");
process.env.NODE_ENV = "test";
process.env.PORT = "3018";
process.env.CLIENT_ORIGINS = "http://localhost:8088";
process.env.CONVERSATION_PROVIDER = "SIMULATED";
const db = createDatabase(connection);
try { await seedScenarios(db); } finally { await db.$disconnect(); }
await import("../src/server.js");
