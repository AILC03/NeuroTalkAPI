import assert from "node:assert/strict";
import { test } from "node:test";
import { GeminiProvider, ProviderError, type GeminiTransport } from "../src/conversation/gemini.js";
import type { ConversationInput } from "../src/conversation/provider.js";
import type { ScenarioSnapshot } from "../src/scenarios/configuration.js";

const snapshot: ScenarioSnapshot = {
  scenarioId: "00000000-0000-4000-8000-000000000001",
  scenarioVersionId: "00000000-0000-4000-8000-000000000002",
  version: 1,
  title: "Entrevista de trabajo",
  category: "WORK",
  aiRole: "entrevistador amable",
  objective: "presentarte en una entrevista",
  initiator: "ASSISTANT",
  context: "Una entrevista inicial para un puesto junior.",
  configuration: {
    scriptVersion: "1",
    initialMessage: "Hola, cuéntame de ti.",
    fields: [{ key: "puesto", label: "Puesto", defaultValue: "desarrollador junior" }],
    prompts: ["a", "b", "c", "d", "e", "f"],
    rules: [],
  },
};

const input: ConversationInput = {
  snapshot, customContext: { puesto: "soporte técnico" }, difficulty: "MEDIUM", userTurn: 1,
  sourceText: "Hola", history: [{ role: "USER", content: "Hola" }],
};

function providerWith(transport: GeminiTransport) {
  return new GeminiProvider({ apiKey: "clave-ficticia", model: "gemini-3.5-flash-lite", timeoutMs: 1_000, transport });
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const okBody = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: " Hola, cuéntame. " }] } }] };

test("envía modelo, clave y cuerpo válido, y devuelve el texto limpio", async () => {
  let capturedUrl = ""; let capturedInit: RequestInit | undefined;
  const provider = providerWith(async (url, init) => { capturedUrl = url; capturedInit = init; return json(okBody); });
  const text = await provider.generate(input);
  assert.equal(text, "Hola, cuéntame.");
  assert.match(capturedUrl, /models\/gemini-3\.5-flash-lite:generateContent$/);
  const headers = capturedInit?.headers as Record<string, string>;
  assert.equal(headers["x-goog-api-key"], "clave-ficticia");
  assert.ok(capturedInit?.signal);
  const body = JSON.parse(String(capturedInit?.body));
  assert.equal(body.contents[0].role, "user");
  assert.equal(JSON.stringify(body).includes("soporte técnico"), true);
});

test("clasifica cuota diaria y límite por minuto de forma distinta", async () => {
  const quota = providerWith(async () => json({ error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded for per day" } }, 429));
  await assert.rejects(quota.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "QUOTA");
  const rate = providerWith(async () => json({ error: { message: "Too many requests per minute" } }, 429));
  await assert.rejects(rate.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "RATE_LIMIT");
});

test("bloqueo de seguridad se distingue de un error técnico", async () => {
  const blocked = providerWith(async () => json({ error: { message: "blocked by safety policy" } }, 400));
  await assert.rejects(blocked.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "BLOCKED");
  const safetyFinish = providerWith(async () => json({ candidates: [{ finishReason: "SAFETY" }] }));
  await assert.rejects(safetyFinish.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "BLOCKED");
  const failure = providerWith(async () => json({ error: { message: "invalid argument" } }, 400));
  await assert.rejects(failure.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "ERROR");
});

test("timeout, error de red y respuesta vacía se normalizan", async () => {
  const timeout = providerWith(async () => { throw Object.assign(new Error("aborted"), { name: "TimeoutError" }); });
  await assert.rejects(timeout.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "TIMEOUT");
  const network = providerWith(async () => { throw new Error("connect ECONNREFUSED"); });
  await assert.rejects(network.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "ERROR");
  const empty = providerWith(async () => json({ candidates: [{ content: { parts: [{ text: "   " }] } }] }));
  await assert.rejects(empty.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "EMPTY");
  const server = providerWith(async () => new Response("boom", { status: 500 }));
  await assert.rejects(server.generate(input), (error: unknown) => error instanceof ProviderError && error.reason === "ERROR");
});

test("un fallo nunca incluye la clave ni el mensaje del proveedor", async () => {
  const provider = providerWith(async () => json({ error: { message: "detalle interno del proveedor" } }, 500));
  await assert.rejects(provider.generate(input), (error: unknown) => {
    const message = String((error as Error).message);
    assert.equal(message.includes("clave-ficticia"), false);
    assert.equal(message.includes("detalle interno"), false);
    return true;
  });
});
