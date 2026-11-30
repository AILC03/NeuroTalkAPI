import assert from "node:assert/strict";
import { test } from "node:test";
import { buildContents, buildGeminiRequest, buildSystemInstruction, recentHistory, type HistoryMessage } from "../src/conversation/prompt.js";
import { PROMPT_HISTORY_LIMIT } from "../src/config/limits.js";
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

const input = (history: HistoryMessage[]) => ({ snapshot, difficulty: "MEDIUM" as const, customContext: { puesto: "soporte técnico" }, history });

test("la ventana conserva solo los turnos recientes y empieza con el usuario", () => {
  const history: HistoryMessage[] = Array.from({ length: 30 }, (_, index) => ({
    role: index % 2 === 0 ? "USER" : "ASSISTANT",
    content: `mensaje ${index + 1}`,
  }));
  const window = recentHistory(history);
  assert.equal(window.length, PROMPT_HISTORY_LIMIT);
  assert.equal(window[0]!.role, "USER");
  assert.equal(window.at(-1)!.content, "mensaje 30");
});

test("una ventana que empieza con el personaje se recorta hasta el turno del usuario", () => {
  const window = recentHistory([
    { role: "ASSISTANT", content: "inicial" },
    { role: "USER", content: "primero" },
    { role: "ASSISTANT", content: "respuesta" },
  ]);
  assert.deepEqual(window.map((message) => message.content), ["primero", "respuesta"]);
  assert.deepEqual(recentHistory([{ role: "ASSISTANT", content: "solo personaje" }]), []);
});

test("sin historial se envía un turno inicial para que el personaje empiece", () => {
  const contents = buildContents(input([]));
  assert.equal(contents.length, 1);
  assert.equal(contents[0]!.role, "user");
  assert.match(contents[0]!.parts[0]!.text, /Inicia la conversación/);
});

test("el contenido enviado usa los roles del proveedor y no incluye identidad", () => {
  const contents = buildContents(input([
    { role: "USER", content: "Hola, soy Ana y mi correo es ana@example.test" },
    { role: "ASSISTANT", content: "Encantado, cuéntame." },
  ]));
  assert.deepEqual(contents.map((item) => item.role), ["user", "model"]);
  const system = buildSystemInstruction(input([]));
  assert.match(system, /entrevistador amable/);
  assert.match(system, /soporte técnico/);
  assert.equal(/ana@example\.test/.test(system), false);
  assert.equal(/correo/i.test(system), false);
});

test("la solicitud fija modelo de respuesta y límite de tokens sin exponer la clave", () => {
  const request = buildGeminiRequest(input([{ role: "USER", content: "Hola" }]));
  assert.equal(request.generationConfig.maxOutputTokens, 512);
  assert.equal(request.contents.length, 1);
  assert.equal(JSON.stringify(request).includes("ana@example.test"), false);
  assert.equal(JSON.stringify(request).includes("scenarioVersionId"), false);
});
