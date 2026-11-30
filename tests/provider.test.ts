import assert from "node:assert/strict";
import { test } from "node:test";
import { createConversationProvider } from "../src/conversation/select.js";
import { SimulatedProvider } from "../src/conversation/provider.js";
import { describeStartupError } from "../src/config/env.js";

test("el proveedor simulado es el único disponible en la etapa 1", () => {
  const provider = createConversationProvider({ CONVERSATION_PROVIDER: "SIMULATED" });
  assert.ok(provider instanceof SimulatedProvider);
});

test("pedir GEMINI sin implementación falla en lugar de degradar a simulador", () => {
  assert.throws(() => createConversationProvider({ CONVERSATION_PROVIDER: "GEMINI" }),
    /El proveedor GEMINI todavía no está implementado/);
});

test("los errores de arranque no imprimen credenciales ajenas a la configuración", () => {
  assert.match(describeStartupError(new Error("Configuración inválida: GEMINI_MODEL")), /^Configuración inválida/);
  assert.match(describeStartupError(new Error("El proveedor GEMINI todavía no está implementado.")), /^El proveedor GEMINI/);
  const secret = "postgresql://user:contrasena-secreta@host:5432/db";
  assert.equal(describeStartupError(new Error(secret)).includes("contrasena-secreta"), false);
  assert.equal(describeStartupError("texto suelto").includes("texto suelto"), false);
});
