import { ProviderError } from "./provider.js";

/**
 * Contrato del transporte HTTP del proveedor. Se inyecta para que las pruebas
 * verifiquen estados, timeouts y respuestas inválidas sin salir a la red ni
 * consumir cuota.
 */
export type GeminiTransport = (input: string, init: RequestInit) => Promise<Response>;

export interface GeminiClientOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  transport?: GeminiTransport;
}

const endpoint = "https://generativelanguage.googleapis.com/v1beta/models";

function isAbort(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

function classifyStatus(status: number, body: string) {
  if (status === 429) return /quota|daily|per day|billing/i.test(body) ? "QUOTA" as const : "RATE_LIMIT" as const;
  if (status === 400 || status === 403) {
    return /safety|blocked|prohibited|policy/i.test(body) ? "BLOCKED" as const : "ERROR" as const;
  }
  return "ERROR" as const;
}

/**
 * Cliente REST compartido por los adaptadores que usan Gemini.
 * Concentra timeout, cabecera de clave y clasificación de errores; nunca propaga
 * el mensaje del proveedor ni la clave.
 */
export function createGeminiClient(options: GeminiClientOptions) {
  const transport = options.transport ?? ((input, init) => fetch(input, init));
  return async function request(body: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await transport(`${endpoint}/${encodeURIComponent(options.model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": options.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      throw new ProviderError(isAbort(error) ? "TIMEOUT" : "ERROR");
    }
    if (!response.ok) {
      // Se lee el cuerpo solo para clasificar; nunca se propaga ni se registra.
      const body = await response.text().catch(() => "");
      throw new ProviderError(classifyStatus(response.status, body));
    }
    return response.json().catch(() => { throw new ProviderError("ERROR"); });
  };
}
