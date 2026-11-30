import type { ScenarioSnapshot } from "../scenarios/configuration.js";
import type { HistoryMessage } from "./prompt.js";

export interface ConversationInput {
  snapshot: ScenarioSnapshot;
  customContext: Record<string, string>;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  userTurn: number;
  sourceText: string | null;
  /** Turnos recientes; el simulador no los necesita, el proveedor real sí. */
  history?: HistoryMessage[];
}

/** Motivos cerrados de fallo del proveedor; nunca se propaga el mensaje original. */
export type ProviderFailure = "QUOTA" | "RATE_LIMIT" | "TIMEOUT" | "EMPTY" | "BLOCKED" | "INVALID_OUTPUT" | "ERROR";

export class ProviderError extends Error {
  constructor(readonly reason: ProviderFailure) {
    super(`Fallo del proveedor: ${reason}`);
    this.name = "ProviderError";
  }
}

export interface ConversationProvider {  /** Identificador persistido en la práctica; el simulador es el valor seguro. */
  readonly name?: "SIMULATED" | "GEMINI";
  /** Modelo real usado por el proveedor; nulo en modo simulado. */
  readonly model?: string;
  generate(input: ConversationInput): Promise<string>;
}

export class SimulatedProvider implements ConversationProvider {
  readonly name = "SIMULATED" as const;
  async generate(input: ConversationInput) {
    const context = input.snapshot.configuration.fields.map((field) => `${field.label}: ${input.customContext[field.key] ?? field.defaultValue}`).join("; ");
    if (input.userTurn === 0) return `Contexto de la práctica: ${context}. ${input.snapshot.configuration.initialMessage}`;
    const prompts = input.snapshot.configuration.prompts;
    const prompt = prompts[(input.userTurn - 1) % prompts.length]!;
    const prefix = input.difficulty === "EASY" ? "Podemos ir paso a paso. " : input.difficulty === "HARD" ? "Considera un ejemplo específico al responder. " : "Gracias por compartirlo. ";
    const round = Math.floor((input.userTurn - 1) / prompts.length);
    const focus = Object.values(input.customContext)[0];
    const continuation = round > 0 ? `Probemos otra perspectiva${focus ? ` en el contexto «${focus}»` : ""}. ` : "";
    // Rama sencilla y explícita: no se presenta como comprensión/evaluación del usuario.
    const support = input.sourceText && /^(no s[eé]|no entiendo|ayuda)[.!\s]*$/i.test(input.sourceText.trim())
      ? "Puedes usar una situación ficticia o una actividad escolar. " : "";
    const contextualStart = input.userTurn === 1 && input.snapshot.initiator === "USER" ? `Contexto de la práctica: ${context}. ` : "";
    return `${contextualStart}${prefix}${continuation}${support}${prompt}`;
  }
}
