import { MAX_REPLY_CHARS } from "../config/limits.js";
import { ProviderError } from "./provider.js";

/**
 * Normaliza el texto del proveedor antes de persistirlo:
 * - elimina marcado HTML para que nunca se interprete como estructura,
 * - descarta caracteres de control,
 * - exige contenido visible y no excesivo.
 *
 * El texto del modelo es no confiable: puede contener etiquetas, enlaces o
 * instrucciones dirigidas a la interfaz.
 */
export function sanitizeReply(raw: string) {
  const text = raw
    // Elimina bloques ejecutables completos antes de quitar etiquetas sueltas.
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) throw new ProviderError("EMPTY");
  if (Array.from(text).length > MAX_REPLY_CHARS) throw new ProviderError("ERROR");
  return text;
}
