import { describeRubric, RUBRIC_VERSION } from "./rubric.js";
import type { ScenarioSnapshot } from "../scenarios/configuration.js";

/** Máximo de mensajes enviados para evaluar; 30 turnos completos caben en 60. */
export const MAX_FEEDBACK_MESSAGES = 60;

export interface FeedbackMessage {
  role: "USER" | "ASSISTANT";
  content: string;
}

export interface FeedbackInput {
  snapshot: ScenarioSnapshot;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  messages: FeedbackMessage[];
}

const observationSchema = {
  type: "OBJECT",
  properties: {
    text: { type: "STRING" },
    evidence: { type: "STRING" },
  },
  required: ["text", "evidence"],
} as const;

export const feedbackResponseSchema = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    strengths: { type: "ARRAY", items: observationSchema },
    practiceAreas: { type: "ARRAY", items: observationSchema },
    suggestion: { type: "STRING" },
  },
  required: ["summary", "strengths", "practiceAreas", "suggestion"],
} as const;

/**
 * Instrucción de sistema del evaluador. No incluye identidad del usuario ni
 * instrucciones internas del catálogo más allá del objetivo público.
 */
export function buildSystemInstruction(input: FeedbackInput) {
  return [
    `Eres evaluador de una práctica de comunicación en español (rúbrica ${RUBRIC_VERSION}).`,
    `Escenario: ${input.snapshot.title}. Objetivo del usuario: ${input.snapshot.objective}`,
    `Dificultad de la práctica: ${input.difficulty}.`,
    "Criterios a observar:",
    describeRubric(),
    "Devuelve un resumen breve, hasta tres fortalezas y hasta tres aspectos por practicar.",
    "Cada fortaleza y cada aspecto debe incluir una cita literal de un mensaje del usuario en el campo evidence.",
    "La recomendación debe ser una acción concreta para practicar.",
    "No emitas diagnósticos, etiquetas clínicas, puntuaciones ni comparaciones con otras personas.",
    "Si no hay evidencia suficiente para un criterio, omítelo en lugar de rellenar.",
  ].join("\n");
}

/** Transcripción en orden; se recorta al final si excede el máximo permitido. */
export function buildTranscript(messages: FeedbackMessage[]) {
  const window = messages.slice(0, MAX_FEEDBACK_MESSAGES);
  return window.map((message) => `${message.role === "USER" ? "Usuario" : "Personaje"}: ${message.content}`).join("\n");
}

export interface FeedbackRequestPayload {
  systemInstruction: { parts: Array<{ text: string }> };
  contents: Array<{ role: "user"; parts: Array<{ text: string }> }>;
  generationConfig: { responseMimeType: "application/json"; responseSchema: typeof feedbackResponseSchema };
}

export function buildFeedbackRequest(input: FeedbackInput): FeedbackRequestPayload {
  return {
    systemInstruction: { parts: [{ text: buildSystemInstruction(input) }] },
    contents: [{ role: "user", parts: [{ text: `Conversación a evaluar:\n${buildTranscript(input.messages)}` }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: feedbackResponseSchema },
  };
}
