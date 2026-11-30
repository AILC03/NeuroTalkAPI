import { MAX_REPLY_CHARS } from "../config/limits.js";
import { ProviderError } from "./provider.js";

/**
 * Limpia texto no confiable: elimina bloques ejecutables, etiquetas y caracteres
 * de control, y normaliza espacios. No impone longitud ni rechaza vacíos.
 */
export function cleanText(raw: string) {
  return raw
    // Elimina bloques ejecutables completos antes de quitar etiquetas sueltas.
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Normaliza el texto del proveedor antes de persistirlo en una conversación:
 * exige contenido visible y no excesivo. El texto del modelo es no confiable.
 */
export function sanitizeReply(raw: string) {
  const text = cleanText(raw);
  if (!text) throw new ProviderError("EMPTY");
  if (Array.from(text).length > MAX_REPLY_CHARS) throw new ProviderError("ERROR");
  return text;
}
