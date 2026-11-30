/**
 * Contrato del transporte HTTP del proveedor. Se inyecta para que las pruebas
 * verifiquen estados, timeouts y respuestas inválidas sin salir a la red ni
 * consumir cuota.
 *
 * La implementación del adaptador que lo usa llega en T4 de la spec 002.
 */
export type GeminiTransport = (input: string, init: RequestInit) => Promise<Response>;

export interface GeminiProviderOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  transport?: GeminiTransport;
}
