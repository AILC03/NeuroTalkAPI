import assert from "node:assert/strict";
import { test } from "node:test";
import { validateFeedback } from "../src/feedback/validation.js";
import { ProviderError } from "../src/conversation/provider.js";

const userMessages = [
  "Buenos días, vengo por la entrevista.",
  "Tengo tres años de experiencia en soporte técnico.",
  "Me gustaría aprender más sobre el equipo.",
];

const valid = {
  summary: "Mantuviste un trato cordial y diste información concreta.",
  strengths: [{ text: "Usaste una fórmula de cortesía al presentarte.", evidence: "Buenos días, vengo por la entrevista" }],
  practiceAreas: [{ text: "Puedes cerrar con una pregunta al entrevistador.", evidence: "Me gustaría aprender más sobre el equipo" }],
  suggestion: "Cierra la entrevista preguntando por los siguientes pasos.",
};

const rejects = (input: unknown, users = userMessages) =>
  assert.throws(() => validateFeedback(input, users), (error: unknown) => error instanceof ProviderError && error.reason === "INVALID_OUTPUT");

test("acepta una salida válida con evidencia verificable", () => {
  const result = validateFeedback(valid, userMessages);
  assert.equal(result.strengths.length, 1);
  assert.equal(result.practiceAreas[0]!.evidence, "Me gustaría aprender más sobre el equipo");
});

test("rechaza campos faltantes, extra y listas demasiado largas", () => {
  rejects({ ...valid, extra: "no permitido" });
  rejects({ ...valid, summary: undefined });
  rejects({ ...valid, strengths: Array.from({ length: 4 }, () => valid.strengths[0]) });
  rejects({ ...valid, strengths: [{ text: "Sin cita" }] });
  rejects({ ...valid, summary: "", suggestion: "" });
  rejects({ ...valid, strengths: [], practiceAreas: [] });
});

test("rechaza evidencia inventada o que no pertenece al usuario", () => {
  rejects({ ...valid, strengths: [{ text: "Fuiste muy claro.", evidence: "Nunca dije esta frase" }] });
  rejects({ ...valid, practiceAreas: [{ text: "Buen cierre.", evidence: "Me gustaría aprender más sobre el equipo" }] }, ["Otra conversación distinta"]);
});

test("rechaza diagnósticos, puntuaciones y etiquetas clínicas", () => {
  rejects({ ...valid, summary: "Tu nivel 3 indica ansiedad social." });
  rejects({ ...valid, suggestion: "Trabaja tu ansiedad." });
  rejects({ ...valid, strengths: [{ text: "Muestra un trastorno del lenguaje.", evidence: "Buenos días, vengo por la entrevista" }] });
});

test("sanea marcado HTML antes de aceptar el texto", () => {
  const result = validateFeedback({
    ...valid,
    strengths: [{ text: "<b>Usaste</b> una fórmula de cortesía.", evidence: "Buenos días, vengo por la entrevista" }],
  }, userMessages);
  assert.equal(result.strengths[0]!.text, "Usaste una fórmula de cortesía.");
});
