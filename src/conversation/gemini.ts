import type { ConversationInput, ConversationProvider } from "./provider.js";
import { buildGeminiRequest } from "./prompt.js";

/** Motivos cerrados de fallo del proveedor; nunca se propaga el mensaje original. */
export type ProviderFailure = "QUOTA" | "RATE_LIMIT" | "TIMEOUT" | "EMPTY" | "BLOCKED" | "ERROR";

export class ProviderError extends Error {
  constructor(readonly reason: ProviderFailure) {
    super(`Fallo del proveedor: ${reason}`);
    this.name = "ProviderError";
  }
}

/**
 * Contrato del transporte HTTP del proveedor. Se inyecta para que las pruebas
 * verifiquen estados, timeouts y respuestas inválidas sin salir a la red ni
 * consumir cuota.
 */
export type GeminiTransport = (input: string, init: RequestInit) => Promise<Response>;

export interface GeminiProviderOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  transport?: GeminiTransport;
}

const endpoint = "https://generativelanguage.googleapis.com/v1beta/models";

function isAbort(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

function classifyStatus(status: number, body: string): ProviderFailure {
  if (status === 429) return /quota|daily|per day|billing/i.test(body) ? "QUOTA" : "RATE_LIMIT";
  if (status === 400 || status === 403) {
    return /safety|blocked|prohibited|policy/i.test(body) ? "BLOCKED" : "ERROR";
  }
  return "ERROR";
}

interface GeminiResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

function extractText(payload: GeminiResponse) {
  const candidate = payload.candidates?.[0];
  if (candidate?.finishReason === "SAFETY") throw new ProviderError("BLOCKED");
  const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) throw new ProviderError("EMPTY");
  return text;
}

/**
 * Adaptador de Gemini. Falla con un motivo normalizado; la política de respaldo
 * pertenece a `practices`, no al proveedor.
 */
export class GeminiProvider implements ConversationProvider {
  readonly name = "GEMINI" as const;
  private readonly transport: GeminiTransport;

  constructor(private readonly options: GeminiProviderOptions) {
    this.transport = options.transport ?? ((input, init) => fetch(input, init));
  }

  get model() { return this.options.model; }

  async generate(input: ConversationInput) {
    const payload = buildGeminiRequest({
      snapshot: input.snapshot,
      difficulty: input.difficulty,
      customContext: input.customContext,
      history: input.history ?? [],
    });
    if (!payload.contents.length) throw new ProviderError("EMPTY");

    let response: Response;
    try {
      response = await this.transport(`${endpoint}/${encodeURIComponent(this.options.model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.options.apiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      throw new ProviderError(isAbort(error) ? "TIMEOUT" : "ERROR");
    }

    if (!response.ok) {
      // Se lee el cuerpo solo para clasificar; nunca se propaga ni se registra.
      const body = await response.text().catch(() => "");
      throw new ProviderError(classifyStatus(response.status, body));
    }

    const parsed = await response.json().catch(() => { throw new ProviderError("ERROR"); });
    return extractText(parsed as GeminiResponse);
  }
}
