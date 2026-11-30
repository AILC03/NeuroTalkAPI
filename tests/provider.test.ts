import assert from "node:assert/strict";
import { test } from "node:test";
import { createConversationProvider } from "../src/conversation/select.js";
import { SimulatedProvider } from "../src/conversation/provider.js";
import { GeminiProvider } from "../src/conversation/gemini.js";
import { describeStartupError } from "../src/config/env.js";

const simulated = { CONVERSATION_PROVIDER: "SIMULATED" as const, GEMINI_API_KEY: undefined, GEMINI_MODEL: undefined, GEMINI_TIMEOUT_MS: 120_000 };

test("el proveedor simulado sigue siendo el modo por defecto", () => {
  const provider = createConversationProvider(simulated);
  assert.ok(provider instanceof SimulatedProvider);
});

test("el modo real construye el adaptador de Gemini con el modelo configurado", () => {
  const provider = createConversationProvider({ CONVERSATION_PROVIDER: "GEMINI", GEMINI_API_KEY: "clave-ficticia",
    GEMINI_MODEL: "gemini-3.5-flash-lite", GEMINI_TIMEOUT_MS: 120_000 });
  assert.ok(provider instanceof GeminiProvider);
  assert.equal(provider.name, "GEMINI");
  assert.equal(provider.model, "gemini-3.5-flash-lite");
});

test("un modo real incompleto falla en lugar de construir un adaptador inválido", () => {
  assert.throws(() => createConversationProvider({ ...simulated, CONVERSATION_PROVIDER: "GEMINI" }),
    /GEMINI_API_KEY y GEMINI_MODEL/);
});

test("los errores de arranque no imprimen credenciales ajenas a la configuración", () => {
  assert.match(describeStartupError(new Error("Configuración inválida: GEMINI_MODEL")), /^Configuración inválida/);
  const secret = "postgresql://user:contrasena-secreta@host:5432/db";
  assert.equal(describeStartupError(new Error(secret)).includes("contrasena-secreta"), false);
  assert.equal(describeStartupError("texto suelto").includes("texto suelto"), false);
});
