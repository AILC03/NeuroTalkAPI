import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeReply } from "../src/conversation/reply.js";
import { ProviderError } from "../src/conversation/provider.js";
import { GeminiProvider } from "../src/conversation/gemini.js";
import type { ConversationInput } from "../src/conversation/provider.js";
import type { ScenarioSnapshot } from "../src/scenarios/configuration.js";

const snapshot: ScenarioSnapshot = {
  scenarioId: "00000000-0000-4000-8000-000000000001",
  scenarioVersionId: "00000000-0000-4000-8000-000000000002",
  version: 1, title: "Entrevista", category: "WORK", aiRole: "entrevistador",
  objective: "presentarte", initiator: "ASSISTANT", context: "Entrevista inicial.",
  configuration: { scriptVersion: "1", initialMessage: "Hola.", fields: [], prompts: ["a", "b", "c", "d", "e", "f"], rules: [] },
};

const input: ConversationInput = { snapshot, customContext: {}, difficulty: "EASY", userTurn: 1, sourceText: "Hola",
  history: [{ role: "USER", content: "Hola" }] };

test("neutraliza marcado HTML y caracteres de control", () => {
  assert.equal(sanitizeReply("<b>Hola</b> <script>alert(1)</script>mundo"), "Hola mundo");
  assert.equal(sanitizeReply("Hola\u0000\u0007 mundo"), "Hola mundo");
  assert.equal(sanitizeReply("  línea 1\n\n\n\nlínea 2  "), "línea 1\n\nlínea 2");
});

test("rechaza respuestas vacías y demasiado largas", () => {
  assert.throws(() => sanitizeReply("   "), (error: unknown) => error instanceof ProviderError && error.reason === "EMPTY");
  assert.throws(() => sanitizeReply("<p></p>"), (error: unknown) => error instanceof ProviderError && error.reason === "EMPTY");
  assert.equal(Array.from(sanitizeReply("á".repeat(2_000))).length, 2_000);
  assert.throws(() => sanitizeReply("á".repeat(2_001)), (error: unknown) => error instanceof ProviderError && error.reason === "ERROR");
});

test("el adaptador devuelve texto saneado y nunca HTML", async () => {
  const provider = new GeminiProvider({ apiKey: "clave-ficticia", model: "gemini-3.5-flash-lite", timeoutMs: 1_000,
    transport: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "<i>Claro</i> que sí." }] } }] }), { status: 200 }) });
  assert.equal(await provider.generate(input), "Claro que sí.");
});
