import assert from "node:assert/strict";
import { test } from "node:test";
import { GeminiFeedbackProvider } from "../src/feedback/gemini.js";
import { ProviderError } from "../src/conversation/provider.js";
import type { ScenarioSnapshot } from "../src/scenarios/configuration.js";

const snapshot: ScenarioSnapshot = {
  scenarioId: "00000000-0000-4000-8000-000000000001",
  scenarioVersionId: "00000000-0000-4000-8000-000000000002",
  version: 1, title: "Entrevista", category: "WORK", aiRole: "entrevistador",
  objective: "presentarte", initiator: "ASSISTANT", context: "Entrevista inicial.",
  configuration: { scriptVersion: "1", initialMessage: "Hola.", fields: [], prompts: ["a", "b", "c", "d", "e", "f"], rules: [] },
};

const input = {
  snapshot, difficulty: "MEDIUM" as const,
  messages: [{ role: "USER" as const, content: "Buenos días, vengo por la entrevista." }],
};

const providerWith = (transport: (url: string, init: RequestInit) => Promise<Response>) =>
  new GeminiFeedbackProvider({ apiKey: "clave-ficticia", model: "gemini-3.5-flash-lite", timeoutMs: 1_000, transport });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const candidate = (text: string, finishReason = "STOP") =>
  json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });

const rejection = (reason: string) => (error: unknown) =>
  error instanceof ProviderError && error.reason === reason;

test("envía el esquema JSON y devuelve la salida decodificada", async () => {
  let body: Record<string, unknown> | undefined;
  const provider = providerWith(async (_url, init) => {
    body = JSON.parse(String(init.body));
    return candidate(JSON.stringify({ summary: "Bien", strengths: [], practiceAreas: [], suggestion: "Sigue" }));
  });
  const result = await provider.generate(input) as { summary: string };
  assert.equal(result.summary, "Bien");
  const generationConfig = (body as { generationConfig: { responseMimeType: string } }).generationConfig;
  assert.equal(generationConfig.responseMimeType, "application/json");
});

test("una salida no JSON se rechaza como INVALID_OUTPUT", async () => {
  const provider = providerWith(async () => candidate("Aquí está tu feedback: todo bien"));
  await assert.rejects(provider.generate(input), rejection("INVALID_OUTPUT"));
});

test("respuesta vacía, bloqueo y límites se normalizan", async () => {
  await assert.rejects(providerWith(async () => candidate("   ")).generate(input), rejection("EMPTY"));
  await assert.rejects(providerWith(async () => json({ candidates: [{ finishReason: "SAFETY" }] })).generate(input), rejection("BLOCKED"));
  await assert.rejects(providerWith(async () => json({ error: { message: "blocked by safety policy" } }, 400)).generate(input), rejection("BLOCKED"));
  await assert.rejects(providerWith(async () => json({ error: { message: "Quota exceeded per day" } }, 429)).generate(input), rejection("QUOTA"));
  await assert.rejects(providerWith(async () => { throw Object.assign(new Error("abort"), { name: "TimeoutError" }); }).generate(input), rejection("TIMEOUT"));
  await assert.rejects(providerWith(async () => new Response("boom", { status: 500 })).generate(input), rejection("ERROR"));
});

test("el fallo no expone la clave ni el mensaje del proveedor", async () => {
  const provider = providerWith(async () => json({ error: { message: "detalle interno" } }, 500));
  await assert.rejects(provider.generate(input), (error: unknown) => {
    const message = String((error as Error).message);
    assert.equal(message.includes("clave-ficticia"), false);
    assert.equal(message.includes("detalle interno"), false);
    return true;
  });
});
