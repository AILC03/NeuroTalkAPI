import "dotenv/config";
import { createDatabase } from "../src/db/client.js";
import { seedScenarios } from "../src/scenarios/seed.js";

if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL antes de cargar el catálogo.");
const db = createDatabase(process.env.DATABASE_URL);
try { await seedScenarios(db); console.log("Catálogo inicial disponible: nueve escenarios versionados."); }
finally { await db.$disconnect(); }
