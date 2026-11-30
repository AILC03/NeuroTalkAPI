/**
 * Rúbrica de la Beta. Es estática y versionada para que los resultados sean
 * comparables: cambiar criterios exige subir `RUBRIC_VERSION`.
 */
export const RUBRIC_VERSION = "beta-1";

export const rubricCriteria = [
  { key: "clarity", label: "Claridad", description: "Los mensajes son comprensibles y completos para la situación." },
  { key: "register", label: "Cortesía y registro", description: "El trato al personaje y el tono son adecuados al contexto." },
  { key: "followUp", label: "Escucha y seguimiento", description: "Las respuestas se conectan con lo que dijo el personaje." },
  { key: "objective", label: "Cumplimiento del objetivo", description: "La conversación avanza hacia el objetivo del escenario." },
] as const;

/** Texto de la rúbrica enviado al modelo. */
export function describeRubric() {
  return rubricCriteria.map((criterion, index) => `${index + 1}. ${criterion.label}: ${criterion.description}`).join("\n");
}
