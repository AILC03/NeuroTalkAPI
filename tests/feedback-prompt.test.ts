import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFeedbackRequest, buildSystemInstruction, buildTranscript, MAX_FEEDBACK_MESSAGES } from "../src/feedback/prompt.js";
import { RUBRIC_VERSION, rubricCriteria } from "../src/feedback/rubric.js";
import type { ScenarioSnapshot } from "../src/scenarios/configuration.js";

const snapshot: ScenarioSnapshot = {
  scenarioId: "00000000-0000-4000-8000-000000000001",
  scenarioVersionId: "00000000-0000-4000-8000-000000000002",
  version: 1,
  title: "Entrevista de trabajo",
  category: "WORK",
  aiRole: "entrevistador",
  objective: "presentarte en una entrevista",
  initiator: "ASSISTANT",
  context: "Entrevista inicial.",
  configuration: { scriptVersion: "1", initialMessage: "Hola.", fields: [], prompts: ["a", "b", "c", "d", "e", "f"], rules: [] },
};

const messages = [
  { role: "USER" as const, content: "Buenos días, vengo por la entrevista." },
  { role: "ASSISTANT" as const, content: "Cuéntame de ti." },
  { role: "USER" as const, content: "Tengo experiencia en soporte técnico." },
];

test("la rúbrica es estable y versionada", () => {
  assert.equal(RUBRIC_VERSION, "beta-1");
  assert.equal(rubricCriteria.length, 4);
  assert.match(buildSystemInstruction({ snapshot, difficulty: "MEDIUM", messages }), /beta-1/);
});

test("la transcripción respeta el orden y el límite de mensajes", () => {
  const transcript = buildTranscript(messages);
  assert.match(transcript, /^Usuario: Buenos días/);
  assert.match(transcript, /Personaje: Cuéntame de ti\./);
  const long = Array.from({ length: MAX_FEEDBACK_MESSAGES + 10 }, (_, index) => ({ role: "USER" as const, content: `mensaje ${index}` }));
  assert.equal(buildTranscript(long).split("\n").length, MAX_FEEDBACK_MESSAGES);
  assert.equal(buildTranscript(long).includes(`mensaje ${MAX_FEEDBACK_MESSAGES}`), false);
});

test("la solicitud exige salida JSON con evidencia y no incluye identidad", () => {
  const request = buildFeedbackRequest({ snapshot, difficulty: "HARD", messages });
  assert.equal(request.generationConfig.responseMimeType, "application/json");
  const schema = request.generationConfig.responseSchema;
  assert.deepEqual(schema.properties.strengths.items.required, ["text", "evidence"]);
  const serialized = JSON.stringify(request);
  assert.equal(serialized.includes("@"), false);
  assert.match(serialized, /presentarte en una entrevista/);
});
