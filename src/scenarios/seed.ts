import type { PrismaClient } from "../generated/prisma/client.js";
import { catalog } from "./catalog.js";
import { canonical } from "./configuration.js";

export async function seedScenarios(db: PrismaClient) {
  // Una transacción por catálogo; no borrar ni reescribir versiones publicadas.
  await db.$transaction(async (tx) => {
    for (const entry of catalog) {
      const scenario = await tx.scenario.upsert({ where: { key: entry.key }, create: { key: entry.key }, update: {} });
      const existing = await tx.scenarioVersion.findUnique({ where: { scenarioId_version: { scenarioId: scenario.id, version: entry.data.version } } });
      if (!existing) await tx.scenarioVersion.create({ data: { scenarioId: scenario.id, ...entry.data } });
      else {
        const current = Object.fromEntries(Object.keys(entry.data).map((key) => [key, existing[key as keyof typeof existing]]));
        if (canonical(current) !== canonical(entry.data)) throw new Error("El catálogo cambió: publica una versión nueva, no sobrescribas una existente.");
      }
    }
  });
}
