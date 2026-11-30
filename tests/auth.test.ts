import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import type { AuthApi } from "../src/auth/service.js";
import { emailSchema, passwordSchema, hashToken, newRefreshToken, signAccess, verifyAccess } from "../src/auth/security.js";

const secret = "test-only-secret-32-characters-minimum";
const userId = randomUUID();
const sessionId = randomUUID();
const user = { id: userId, displayName: "Prueba", email: "prueba@example.test", timeZone: "America/Tijuana", emailVerifiedAt: null,
  consents: [{ type: "AI_PROCESSING" as const, policyVersion: "beta-1", acceptedAt: new Date("2026-11-29T18:00:00.000Z"), revokedAt: null }] };
function fixture() {
  let receivedEmail = "";
  const auth: AuthApi = {
    async register(input) { receivedEmail = input.email; return user; },
    async login() { return { user, accessToken: "access", expiresIn: 900, refreshToken: "r".repeat(64) }; },
    async refresh() { return { accessToken: "renewed", expiresIn: 900, refreshToken: "n".repeat(64) }; },
    async authenticate(token) { assert.equal(token, "access"); return { userId, sessionId }; },
    async logout() {},
    async me(id) { assert.equal(id, userId); return user; },
    async updateProfile(id, data) { assert.equal(id, userId); return { ...user, ...data }; },
    async deleteAccount(id) { assert.equal(id, userId); },
    async requestVerification() { return { alreadyVerified: false }; },
    async confirmVerification() {},
    async requestPasswordReset() {},
    async confirmPasswordReset() {},
    async revokeConsent() {},
  };
  return { app: createApp(parseEnv({ NODE_ENV: "test" }), auth), email: () => receivedEmail };
}

test("registro normaliza correo y rechaza campos privilegiados", async () => {
  const { app, email } = fixture();
  await request(app).post("/api/v1/auth/register").send({ displayName: "Prueba", email: "  PRUEBA@example.test ", password: "password-test-123",
    acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } }).expect(201);
  assert.equal(email(), "prueba@example.test");
  await request(app).post("/api/v1/auth/register").send({ displayName: "Prueba", email: user.email, password: "password-test-123", role: "ADMIN",
    acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } }).expect(400);
  await request(app).post("/api/v1/auth/register").send({ displayName: "Prueba", email: user.email, password: "password-test-123" }).expect(400);
  await request(app).post("/api/v1/auth/register").send({ displayName: "Prueba", email: user.email, password: "password-test-123",
    acceptances: { privacyNotice: true, aiProcessing: false, adultDeclaration: true } }).expect(400);
});

test("validación de contraseñas usa bytes sin truncar y correo normalizado", () => {
  assert.equal(passwordSchema.safeParse("a".repeat(72)).success, true);
  assert.equal(passwordSchema.safeParse("á".repeat(37)).success, false);
  assert.equal(passwordSchema.safeParse("short").success, false);
  assert.equal(emailSchema.parse(" A@Example.test "), "a@example.test");
});

test("tokens tienen alta entropía, hash y JWT verificado", () => {
  const refresh = newRefreshToken();
  assert.notEqual(refresh, newRefreshToken());
  assert.equal(hashToken(refresh).length, 64);
  const access = signAccess(userId, sessionId, secret);
  assert.deepEqual(verifyAccess(access, secret), { userId, sessionId });
  assert.throws(() => verifyAccess(access, "different-secret"));
  assert.throws(() => verifyAccess("invalid", secret));
});

test("Android recibe refresh; web solo cookie HttpOnly y requiere Origin/marcador CSRF", async () => {
  const { app } = fixture();
  const input = { email: user.email, password: "password-test-123" };
  const native = await request(app).post("/api/v1/auth/login").send({ ...input, platform: "android" }).expect(200);
  assert.ok(native.body.refreshToken);
  await request(app).post("/api/v1/auth/login").send({ ...input, platform: "web" }).expect(403);
  const web = await request(app).post("/api/v1/auth/login").set("Origin", "http://localhost:8081").set("X-CSRF-Token", "1")
    .send({ ...input, platform: "web" }).expect(200);
  assert.equal(web.body.refreshToken, undefined);
  assert.match(String(web.headers["set-cookie"]), /HttpOnly/);
});

test("refresh web no acepta body token ni falta de marcador de origen", async () => {
  const { app } = fixture();
  await request(app).post("/api/v1/auth/refresh").set("Cookie", `neurotalk_refresh=${"r".repeat(64)}`)
    .send({ platform: "web" }).expect(403);
  const result = await request(app).post("/api/v1/auth/refresh").set("Origin", "http://localhost:8081").set("X-CSRF-Token", "1")
    .set("Cookie", `neurotalk_refresh=${"r".repeat(64)}`).send({ platform: "web" }).expect(200);
  assert.equal(result.body.refreshToken, undefined);
});

test("perfil requiere Bearer y rechaza cambios de correo y zona inválida", async () => {
  const { app } = fixture();
  await request(app).get("/api/v1/users/me").expect(401);
  await request(app).get("/api/v1/users/me").set("Authorization", "Bearer access").expect(200);
  await request(app).patch("/api/v1/users/me").set("Authorization", "Bearer access").send({ email: "other@example.test" }).expect(400);
  await request(app).patch("/api/v1/users/me").set("Authorization", "Bearer access").send({ timeZone: "not-a-zone" }).expect(400);
  const updated = await request(app).patch("/api/v1/users/me").set("Authorization", "Bearer access").send({ displayName: "Nuevo" }).expect(200);
  assert.equal(updated.body.displayName, "Nuevo");
});

test("logout y eliminación usan identidad autenticada; borrado exige contraseña", async () => {
  const { app } = fixture();
  await request(app).post("/api/v1/auth/logout").set("Authorization", "Bearer access").expect(204);
  await request(app).delete("/api/v1/users/me").set("Authorization", "Bearer access").send({}).expect(400);
  await request(app).delete("/api/v1/users/me").set("Authorization", "Bearer access").send({ password: "password-test-123" }).expect(204);
});

test("sin conexión configurada auth devuelve 503, no un login ficticio", async () => {
  const response = await request(createApp(parseEnv({ NODE_ENV: "test" }))).post("/api/v1/auth/login").send({}).expect(503);
  assert.equal(response.body.error.code, "AUTH_NOT_CONFIGURED");
});
