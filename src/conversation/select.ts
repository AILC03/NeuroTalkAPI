import type { AppConfig } from "../config/env.js";
import { GeminiProvider } from "./gemini.js";
import { SimulatedProvider, type ConversationProvider } from "./provider.js";

type ProviderConfig = Pick<AppConfig, "CONVERSATION_PROVIDER" | "GEMINI_API_KEY" | "GEMINI_MODEL" | "GEMINI_TIMEOUT_MS">;

/**
 * Elige el proveedor según la configuración del servidor. El cliente nunca decide
 * el proveedor ni puede forzar el modo real.
 *
 * `parseEnv` ya exige clave y modelo en modo GEMINI; la comprobación se repite aquí
 * para que un uso directo de esta función no construya un adaptador incompleto.
 */
export function createConversationProvider(config: ProviderConfig): ConversationProvider {
  if (config.CONVERSATION_PROVIDER === "SIMULATED") return new SimulatedProvider();
  if (!config.GEMINI_API_KEY || !config.GEMINI_MODEL) {
    throw new Error("Configuración inválida: GEMINI_API_KEY y GEMINI_MODEL son obligatorias cuando CONVERSATION_PROVIDER=GEMINI.");
  }
  return new GeminiProvider({
    apiKey: config.GEMINI_API_KEY,
    model: config.GEMINI_MODEL,
    timeoutMs: config.GEMINI_TIMEOUT_MS,
  });
}
