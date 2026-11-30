import { ProviderError } from "../conversation/provider.js";
import { createGeminiClient, type GeminiClientOptions } from "../conversation/geminiClient.js";
import { buildFeedbackRequest, type FeedbackInput } from "./prompt.js";

export interface FeedbackProvider {
  /** Modelo que generó la retroalimentación; se persiste para trazabilidad. */
  readonly model: string;
  /** Devuelve la salida cruda del modelo; la validación estructural ocurre después. */
  generate(input: FeedbackInput): Promise<unknown>;
}

interface GeminiResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

/** Extrae y decodifica el JSON de la respuesta; el texto del modelo no es confiable. */
export function extractJson(payload: GeminiResponse) {
  const candidate = payload.candidates?.[0];
  if (candidate?.finishReason === "SAFETY") throw new ProviderError("BLOCKED");
  const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) throw new ProviderError("EMPTY");
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError("INVALID_OUTPUT");
  }
}

export class GeminiFeedbackProvider implements FeedbackProvider {
  readonly model: string;
  private readonly request: ReturnType<typeof createGeminiClient>;

  constructor(options: GeminiClientOptions) {
    this.model = options.model;
    this.request = createGeminiClient(options);
  }

  async generate(input: FeedbackInput) {
    const parsed = await this.request(buildFeedbackRequest(input));
    return extractJson(parsed as GeminiResponse);
  }
}
