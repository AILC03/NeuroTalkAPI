import { z } from "zod";
import { REPLY_LEASE_MS } from "./limits.js";

const origin = z.string().url().refine((value) => {
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
}, "Usa un origen HTTP(S) sin ruta ni barra final.");

export const PROVIDER_TIMEOUT_MIN_MS = 5_000;
export const PROVIDER_TIMEOUT_MAX_MS = 120_000;
export const PROVIDER_TIMEOUT_DEFAULT_MS = 120_000;

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGINS: z.string().default("http://localhost:8081"),
  // Solo dos proveedores: el simulador y Gemini. OpenAI no se usa en la Beta.
  CONVERSATION_PROVIDER: z.enum(["SIMULATED", "GEMINI"]).default("SIMULATED"),
  GEMINI_API_KEY: z.string().trim().min(1).max(512).optional(),
  GEMINI_MODEL: z.string().trim().min(1).max(120).optional(),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(PROVIDER_TIMEOUT_MIN_MS).max(PROVIDER_TIMEOUT_MAX_MS)
    .default(PROVIDER_TIMEOUT_DEFAULT_MS),
  DATABASE_URL: z.string().url().refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol)).optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  // Correo transaccional con Brevo. Las tres variables se configuran juntas.
  BREVO_API_KEY: z.string().trim().min(1).max(256).optional(),
  EMAIL_FROM_ADDRESS: z.string().trim().toLowerCase().email().max(254).optional(),
  EMAIL_FROM_NAME: z.string().trim().min(1).max(80).default("NeuroTalk"),
  APP_WEB_URL: z.string().url().refine((value) => {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && url.origin === value;
  }, "Usa una URL HTTP(S) sin ruta ni barra final.").optional(),
  // Confianza en el proxy de Render. Desactivada por defecto: en local permitiría
  // falsear X-Forwarded-For y saltarse los límites por IP.
  TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});

/**
 * El timeout del proveedor debe vencer antes que el arrendamiento de la operación;
 * si no, una respuesta válida se descartaría como REPLY_TIMEOUT.
 */
export function assertTimeoutBelowLease(timeoutMs: number, leaseMs = REPLY_LEASE_MS) {
  if (timeoutMs >= leaseMs) {
    throw new Error("Configuración inválida: GEMINI_TIMEOUT_MS debe ser menor que el arrendamiento de la operación.");
  }
}

/**
 * Solo los mensajes propios de configuración son seguros de imprimir: cualquier
 * otro texto puede contener cadenas de conexión con credenciales.
 */
export function describeStartupError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /^(Configuración|Configura|El proveedor GEMINI)/.test(message)
    ? message
    : "Configuración de inicio inválida. Revisa las variables documentadas en .env.example.";
}

export function parseEnv(input: NodeJS.ProcessEnv) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    // Nunca incluir valores de entorno (pueden ser secretos) en el error.
    throw new Error(`Configuración inválida: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
  }
  const origins = parsed.data.CLIENT_ORIGINS.split(",").map((value) => value.trim());
  if (!z.array(origin).min(1).safeParse(origins).success) {
    throw new Error("Configuración inválida: CLIENT_ORIGINS");
  }
  if (Boolean(parsed.data.DATABASE_URL) !== Boolean(parsed.data.JWT_ACCESS_SECRET)) {
    throw new Error("Configura DATABASE_URL y JWT_ACCESS_SECRET juntas para habilitar autenticación.");
  }
  if (parsed.data.NODE_ENV === "production" && !parsed.data.DATABASE_URL) {
    throw new Error("Configura PostgreSQL y autenticación antes de iniciar en producción.");
  }
  // Las variables del proveedor real solo son obligatorias en modo GEMINI.
  if (parsed.data.CONVERSATION_PROVIDER === "GEMINI" && (!parsed.data.GEMINI_API_KEY || !parsed.data.GEMINI_MODEL)) {
    throw new Error("Configuración inválida: GEMINI_API_KEY y GEMINI_MODEL son obligatorias cuando CONVERSATION_PROVIDER=GEMINI.");
  }
  assertTimeoutBelowLease(parsed.data.GEMINI_TIMEOUT_MS);
  // El correo se habilita solo con la clave de Brevo; entonces exige remitente y URL.
  const emailParts = [parsed.data.BREVO_API_KEY, parsed.data.EMAIL_FROM_ADDRESS, parsed.data.APP_WEB_URL];
  const emailConfigured = Boolean(parsed.data.BREVO_API_KEY);
  if (emailParts.some(Boolean) && !emailParts.every(Boolean)) {
    throw new Error("Configuración inválida: BREVO_API_KEY, EMAIL_FROM_ADDRESS y APP_WEB_URL se configuran juntas.");
  }
  return { ...parsed.data, clientOrigins: origins, emailConfigured };
}

export type AppConfig = ReturnType<typeof parseEnv>;
