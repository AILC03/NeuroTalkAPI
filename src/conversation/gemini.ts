import type { ConversationInput, ConversationProvider } from "./provider.js";
import { ProviderError, type ProviderFailure } from "./provider.js";
import { buildGeminiRequest } from "./prompt.js";
import { sanitizeReply } from "./reply.js";
import { createGeminiClient, type GeminiClientOptions, type GeminiTransport } from "./geminiClient.js";

export { ProviderError };
export type { ProviderFailure, GeminiTransport };

export type GeminiProviderOptions = GeminiClientOptions;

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
 * Adaptador de Gemini para conversación. Falla con un motivo normalizado; la
 * política de respaldo pertenece a `practices`, no al proveedor.
 */
export class GeminiProvider implements ConversationProvider {
  readonly name = "GEMINI" as const;
  private readonly request: ReturnType<typeof createGeminiClient>;

  constructor(private readonly options: GeminiProviderOptions) {
    this.request = createGeminiClient(options);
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
    const parsed = await this.request(payload);
    return sanitizeReply(extractText(parsed as GeminiResponse));
  }
}
