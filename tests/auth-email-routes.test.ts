import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { AppError } from "../src/http/errors.js";
import type { AuthApi } from "../src/auth/service.js";

const secret = "test-only-secret-32-characters-minimum";
const userId = randomUUID();
const sessionId = randomUUID();
const user = { id: userId, displayName: "Prueba", email: "prueba@example.test", timeZone: "America/Tijuana", emailVerifiedAt: null,
  consents: [{ type: "AI_PROCESSING" as const, policyVersion: "beta-1", acceptedAt: new Date("2026-11-29T18:00:00.000Z"), revokedAt: null }] };

function fixture(options: { verified?: boolean; fail?: "EMAIL_NOT_CONFIGURED" | "INVALID_TOKEN" } = {}) {
  const calls = { verification: 0, reset: 0, confirmReset: 0 };
  const auth: AuthApi = {
    async register() { return user; },
    async login() { return { user, accessToken: "access", expiresIn: 900, refreshToken: "r".repeat(64) }; },
    async refresh() { return { accessToken: "renewed", expiresIn: 900, refreshToken: "n".repeat(64) }; },
    async authenticate(token) { assert.equal(token, "access"); return { userId, sessionId }; },
    async logout() {},
    async me() { return user; },
    async updateProfile(_id, data) { return { ...user, ...data }; },
    async deleteAccount() {},
    async requestVerification() {
      calls.verification += 1;
      if (options.fail === "EMAIL_NOT_CONFIGURED") throw new AppError(503, "EMAIL_NOT_CONFIGURED", "Correo no configurado.");
      return { alreadyVerified: Boolean(options.verified) };
    },
    async confirmVerification(token) {
      assert.equal(token.length > 15, true);
      if (options.fail === "INVALID_TOKEN") throw new AppError(400, "INVALID_TOKEN", "El enlace no es válido o caducó.");
    },
    async requestPasswordReset() {
      calls.reset += 1;
      if (options.fail === "EMAIL_NOT_CONFIGURED") throw new AppError(503, "EMAIL_NOT_CONFIGURED", "Correo no configurado.");
    },
    async confirmPasswordReset() {
      calls.confirmReset += 1;
      if (options.fail === "INVALID_TOKEN") throw new AppError(400, "INVALID_TOKEN", "El enlace no es válido o caducó.");
    },
    async revokeConsent() {},
  };
  return { app: createApp(parseEnv({ NODE_ENV: "test" }), auth), calls };
}

const bearer = { Authorization: "Bearer access" };
const token = "a".repeat(43);

test("la verificación exige sesión y responde 202 sin token", async () => {
  const { app, calls } = fixture();
  await request(app).post("/api/v1/auth/verification/request").expect(401);
  const response = await request(app).post("/api/v1/auth/verification/request").set(bearer).expect(202);
  assert.equal(JSON.stringify(response.body).includes(token), false);
  assert.equal(calls.verification, 1);
});

test("una cuenta ya verificada responde 204 sin enviar correo", async () => {
  const { app } = fixture({ verified: true });
  await request(app).post("/api/v1/auth/verification/request").set(bearer).expect(204);
});

test("confirmar verificación responde 204 y un token inválido 400", async () => {
  const ok = fixture();
  await request(ok.app).post("/api/v1/auth/verification/confirm").send({ token }).expect(204);
  const invalid = fixture({ fail: "INVALID_TOKEN" });
  const response = await request(invalid.app).post("/api/v1/auth/verification/confirm").send({ token }).expect(400);
  assert.equal(response.body.error.code, "INVALID_TOKEN");
  await request(ok.app).post("/api/v1/auth/verification/confirm").send({ token: "corto" }).expect(400);
});

test("la recuperación responde 202 igual para cualquier correo", async () => {
  const { app, calls } = fixture();
  await request(app).post("/api/v1/auth/password-reset/request").send({ email: "existe@example.test" }).expect(202);
  await request(app).post("/api/v1/auth/password-reset/request").send({ email: "no-existe@example.test" }).expect(202);
  assert.equal(calls.reset, 2);
  await request(app).post("/api/v1/auth/password-reset/request").send({ email: "no-es-correo" }).expect(400);
});

test("confirmar recuperación responde 204 y valida la contraseña", async () => {
  const { app, calls } = fixture();
  await request(app).post("/api/v1/auth/password-reset/confirm").send({ token, newPassword: "nueva-password-123" }).expect(204);
  assert.equal(calls.confirmReset, 1);
  await request(app).post("/api/v1/auth/password-reset/confirm").send({ token, newPassword: "corta" }).expect(400);
});

test("sin configuración de correo responde 503", async () => {
  const { app } = fixture({ fail: "EMAIL_NOT_CONFIGURED" });
  await request(app).post("/api/v1/auth/verification/request").set(bearer).expect(503);
  await request(app).post("/api/v1/auth/password-reset/request").send({ email: "existe@example.test" }).expect(503);
});

test("el límite de solicitudes de correo devuelve 429", async () => {
  const { app } = fixture();
  for (let index = 0; index < 5; index += 1) {
    await request(app).post("/api/v1/auth/password-reset/request").send({ email: "limite@example.test" }).expect(202);
  }
  const blocked = await request(app).post("/api/v1/auth/password-reset/request").send({ email: "limite@example.test" }).expect(429);
  assert.equal(blocked.body.error.code, "RATE_LIMITED");
});
