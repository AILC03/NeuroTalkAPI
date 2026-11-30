import { z } from "zod";
import { cleanText } from "../conversation/reply.js";
import { ProviderError } from "../conversation/provider.js";

export interface Observation {
  text: string;
  evidence: string;
}

export interface ValidatedFeedback {
  summary: string;
  strengths: Observation[];
  practiceAreas: Observation[];
  suggestion: string;
}

const observation = z.object({
  text: z.string().min(1).max(280),
  evidence: z.string().min(5).max(200),
}).strict();

const schema = z.object({
  summary: z.string().min(1).max(500),
  strengths: z.array(observation).max(3),
  practiceAreas: z.array(observation).max(3),
  suggestion: z.string().min(1).max(400),
}).strict();

/** Términos que implican diagnóstico o calificación global; nunca son aceptables. */
const forbidden = /\b(diagn[oó]stic\w*|trastorn\w*|s[ií]ndrome|ansiedad|depresi[oó]n|autismo|puntuaci[oó]n|puntaje|calificaci[oó]n|nivel\s+\d|nota\s+final)\b/i;

function normalize(value: string) {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[«»"“”'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function check(condition: boolean) {
  if (!condition) throw new ProviderError("INVALID_OUTPUT");
}

function checkObservations(list: Observation[], normalizedMessages: string[]) {
  for (const item of list) {
    check(!forbidden.test(item.text));
    check(!forbidden.test(item.evidence));
    // La cita debe existir literalmente en algún mensaje del usuario.
    check(normalizedMessages.some((message) => message.includes(normalize(item.evidence))));
  }
}

/**
 * Valida la salida del modelo y verifica que cada cita exista en la participación
 * del usuario. Cualquier desviación se rechaza como INVALID_OUTPUT; nunca se
 * repara ni se completa automáticamente.
 */
export function validateFeedback(raw: unknown, userMessages: string[]): ValidatedFeedback {
  const parsed = schema.safeParse(raw);
  check(parsed.success);
  if (!parsed.success) throw new ProviderError("INVALID_OUTPUT");

  const feedback: ValidatedFeedback = {
    summary: cleanText(parsed.data.summary),
    suggestion: cleanText(parsed.data.suggestion),
    strengths: parsed.data.strengths.map((item) => ({ text: cleanText(item.text), evidence: cleanText(item.evidence) })),
    practiceAreas: parsed.data.practiceAreas.map((item) => ({ text: cleanText(item.text), evidence: cleanText(item.evidence) })),
  };

  check(Boolean(feedback.summary) && Boolean(feedback.suggestion));
  check(!forbidden.test(feedback.summary) && !forbidden.test(feedback.suggestion));
  check(feedback.strengths.length + feedback.practiceAreas.length > 0);

  const normalizedMessages = userMessages.map(normalize);
  checkObservations(feedback.strengths, normalizedMessages);
  checkObservations(feedback.practiceAreas, normalizedMessages);

  return feedback;
}
