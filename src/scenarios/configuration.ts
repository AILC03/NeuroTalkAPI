import { z } from "zod";
import { parseInput } from "../http/validation.js";

export const configurationSchema = z.object({
  scriptVersion: z.literal("1"),
  initialMessage: z.string().min(1),
  fields: z.array(z.object({ key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/), label: z.string(), defaultValue: z.string() })),
  prompts: z.array(z.string().min(1)).min(6),
  rules: z.array(z.string()),
}).strict();

export const snapshotSchema = z.object({
  scenarioId: z.uuid(), scenarioVersionId: z.uuid(), version: z.number().int(),
  title: z.string(), category: z.enum(["WORK", "ACADEMIC", "DAILY"]),
  aiRole: z.string(), objective: z.string(), initiator: z.enum(["USER", "ASSISTANT"]),
  context: z.string(), configuration: configurationSchema,
});
export type ScenarioSnapshot = z.infer<typeof snapshotSchema>;

export function parseCustomContext(configuration: z.infer<typeof configurationSchema>, input: unknown) {
  const shape = Object.fromEntries(configuration.fields.map((field) => [field.key, z.string().trim().min(1).max(500).default(field.defaultValue)]));
  return parseInput(z.object(shape).strict(), input);
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
