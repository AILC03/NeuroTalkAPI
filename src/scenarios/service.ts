import type { PrismaClient, ScenarioVersion } from "../generated/prisma/client.js";
import { AppError } from "../http/errors.js";
import { configurationSchema } from "./configuration.js";

function publicScenario(row: ScenarioVersion) {
  const config = configurationSchema.parse(row.configuration);
  return { id: row.scenarioId, versionId: row.id, version: row.version, title: row.title, category: row.category,
    description: row.description, aiRole: row.aiRole, objective: row.objective, initiator: row.initiator,
    estimatedMinMinutes: row.estimatedMinMinutes, estimatedMaxMinutes: row.estimatedMaxMinutes,
    contextFields: config.fields.map(({ key, label, defaultValue }) => ({ key, label, defaultValue })),
    startInstruction: row.initiator === "USER" ? config.initialMessage : null };
}

export class ScenarioService {
  constructor(private readonly db: PrismaClient) {}
  async list(input: { category?: "WORK" | "ACADEMIC" | "DAILY"; search?: string }) {
    const scenarios = await this.db.scenario.findMany({ where: { isActive: true }, orderBy: { key: "asc" },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
    const search = input.search?.toLocaleLowerCase("es");
    const items = scenarios.flatMap((item) => item.versions[0] ? [publicScenario(item.versions[0])] : [])
      .filter((item) => (!input.category || item.category === input.category) && (!search || item.title.toLocaleLowerCase("es").includes(search)));
    // Catálogo acotado a nueve elementos. Prácticas y mensajes sí usan paginación.
    return { items, nextCursor: null };
  }
  async get(id: string) {
    const row = await this.db.scenarioVersion.findFirst({ where: { scenarioId: id, scenario: { isActive: true } }, orderBy: { version: "desc" } });
    if (!row) throw new AppError(404, "NOT_FOUND", "Escenario no disponible.");
    return publicScenario(row);
  }
}
