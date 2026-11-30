import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_REPLY_CHARS, PROMPT_HISTORY_LIMIT, REPLY_LEASE_MS } from "../src/config/limits.js";
import { PROVIDER_TIMEOUT_DEFAULT_MS, PROVIDER_TIMEOUT_MAX_MS } from "../src/config/env.js";

test("las constantes de conversación son coherentes con los límites vigentes", () => {
  // 30 mensajes USER por práctica: la ventana debe ser menor que el máximo.
  assert.equal(PROMPT_HISTORY_LIMIT, 20);
  assert.ok(PROMPT_HISTORY_LIMIT < 30);
  // La respuesta no puede ser mayor que un mensaje USER.
  assert.equal(MAX_REPLY_CHARS, 2_000);
  // El timeout del proveedor nunca debe alcanzar el arrendamiento.
  assert.ok(PROVIDER_TIMEOUT_MAX_MS < REPLY_LEASE_MS);
  assert.ok(PROVIDER_TIMEOUT_DEFAULT_MS < REPLY_LEASE_MS);
});
