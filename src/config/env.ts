import { z } from "zod";

const origin = z.string().url().refine((value) => {
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && url.origin === value;
}, "Usa un origen HTTP(S) sin ruta ni barra final.");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGINS: z.string().default("http://localhost:8081"),
  CONVERSATION_PROVIDER: z.literal("SIMULATED").default("SIMULATED"),
  DATABASE_URL: z.string().url().refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol)).optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
});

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
  return { ...parsed.data, clientOrigins: origins };
}

export type AppConfig = ReturnType<typeof parseEnv>;
