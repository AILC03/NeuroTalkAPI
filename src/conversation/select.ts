import type { AppConfig } from "../config/env.js";
import { SimulatedProvider, type ConversationProvider } from "./provider.js";

/**
 * Elige el proveedor según la configuración del servidor.
 * GEMINI se reconoce desde la etapa 1, pero su adaptador llega en la etapa 2: se
 * falla de forma explícita en vez de degradar a simulador, porque cambiar de modo
 * en silencio falsearía la práctica del usuario.
 */
export function createConversationProvider(config: Pick<AppConfig, "CONVERSATION_PROVIDER">): ConversationProvider {
  if (config.CONVERSATION_PROVIDER === "SIMULATED") return new SimulatedProvider();
  throw new Error("El proveedor GEMINI todavía no está implementado. Usa CONVERSATION_PROVIDER=SIMULATED hasta completar la etapa 2.");
}
