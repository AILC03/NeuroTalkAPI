import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { assertTimeoutBelowLease, parseEnv, PROVIDER_TIMEOUT_DEFAULT_MS } from "../src/config/env.js";
import { REPLY_LEASE_MS } from "../src/config/limits.js";
import { errorHandler } from "../src/http/errors.js";

const app = createApp(parseEnv({ NODE_ENV: "test" }));

test("health es liveness, identifica el proveedor activo y no expone secretos", async () => {
  const response = await request(app).get("/api/v1/health").expect(200);
  assert.deepEqual(response.body, { status: "ok", service: "neurotalk-api", mode: "SIMULATED" });
  assert.equal(response.headers["x-powered-by"], undefined);
  assert.ok(response.headers["x-content-type-options"]);
  assert.match(String(response.headers["x-request-id"]), /^[0-9a-f-]{36}$/);
  assert.equal(response.headers["cache-control"], "no-store");
});

test("health informa el proveedor real sin exponer clave ni modelo", async () => {
  const real = createApp(parseEnv({ NODE_ENV: "test", CONVERSATION_PROVIDER: "GEMINI",
    GEMINI_API_KEY: "clave-ficticia-de-prueba", GEMINI_MODEL: "gemini-3.8-flash" }));
  const response = await request(real).get("/api/v1/health").expect(200);
  assert.deepEqual(response.body, { status: "ok", service: "neurotalk-api", mode: "GEMINI" });
  const serialized = JSON.stringify(response.body);
  assert.equal(serialized.includes("clave-ficticia"), false);
  assert.equal(serialized.includes("gemini-3.8-flash"), false);
});

test("ruta inexistente devuelve error estándar con ID generado por servidor", async () => {
  const response = await request(app).get("/missing").set("X-Request-Id", "untrusted").expect(404);
  assert.equal(response.body.error.code, "NOT_FOUND");
  assert.equal(response.body.error.requestId, response.headers["x-request-id"]);
  assert.notEqual(response.body.error.requestId, "untrusted");
});

test("CORS admite solo el origen configurado y permite cliente nativo sin Origin", async () => {
  const response = await request(app).get("/api/v1/health").set("Origin", "http://localhost:8081").expect(200);
  assert.equal(response.headers["access-control-allow-origin"], "http://localhost:8081");
  const denied = await request(app).get("/api/v1/health").set("Origin", "https://untrusted.example").expect(403);
  assert.equal(denied.body.error.code, "ORIGIN_NOT_ALLOWED");
  assert.equal(denied.headers["access-control-allow-origin"], undefined);
  await request(app).get("/api/v1/health").expect(200);
});

test("preflight responde sin ejecutar rutas", async () => {
  await request(app).options("/api/v1/health")
    .set("Origin", "http://localhost:8081").set("Access-Control-Request-Method", "GET").expect(204);
});

test("JSON inválido no refleja contenido recibido", async () => {
  const response = await request(app).post("/unknown").type("json").send('{"secret":').expect(400);
  assert.equal(response.body.error.code, "INVALID_JSON");
  assert.ok(!JSON.stringify(response.body).includes("secret"));
});

test("rechaza cuerpo demasiado grande", async () => {
  const response = await request(app).post("/unknown").send({ text: "x".repeat(17_000) }).expect(413);
  assert.equal(response.body.error.code, "PAYLOAD_TOO_LARGE");
});

test("errores internos no exponen stack ni mensaje original", async () => {
  const failingApp = express();
  failingApp.use((_req, res, next) => { res.locals.requestId = "test-id"; next(); });
  failingApp.get("/", () => { throw new Error("private-database-credential"); });
  failingApp.use(errorHandler);
  const response = await request(failingApp).get("/").expect(500);
  assert.deepEqual(response.body, { error: { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado.", requestId: "test-id" } });
});

test("configuración usa simulador por defecto", () => {
  const config = parseEnv({});
  assert.equal(config.PORT, 3000);
  assert.equal(config.CONVERSATION_PROVIDER, "SIMULATED");
});

test("configuración rechaza puertos, orígenes y proveedor real no habilitado", () => {
  for (const PORT of ["", "0", "65536", "abc", "3.5"]) assert.throws(() => parseEnv({ PORT }));
  for (const CLIENT_ORIGINS of ["*", "", "https://example.com/path", "https://example.com/"]) {
    assert.throws(() => parseEnv({ CLIENT_ORIGINS }));
  }
  assert.throws(() => parseEnv({ CONVERSATION_PROVIDER: "OPENAI" }));
  assert.throws(() => parseEnv({ NODE_ENV: "invalid" }));
  assert.throws(() => parseEnv({ NODE_ENV: "production" }));
  assert.throws(() => parseEnv({ DATABASE_URL: "postgresql://user:secret@localhost/db" }));
  assert.throws(() => parseEnv({ DATABASE_URL: "https://example.test", JWT_ACCESS_SECRET: "x".repeat(32) }));
  assert.throws(() => parseEnv({ DATABASE_URL: "postgresql://user:secret@localhost/db", JWT_ACCESS_SECRET: "short" }));
});

test("configuración de Gemini exige clave y modelo solo en modo real", () => {
  const simulated = parseEnv({});
  assert.equal(simulated.GEMINI_TIMEOUT_MS, PROVIDER_TIMEOUT_DEFAULT_MS);
  assert.equal(simulated.GEMINI_API_KEY, undefined);

  assert.throws(() => parseEnv({ CONVERSATION_PROVIDER: "GEMINI" }));
  assert.throws(() => parseEnv({ CONVERSATION_PROVIDER: "GEMINI", GEMINI_API_KEY: "k" }));
  assert.throws(() => parseEnv({ CONVERSATION_PROVIDER: "GEMINI", GEMINI_API_KEY: "k", GEMINI_MODEL: "   " }));
  assert.throws(() => parseEnv({ CONVERSATION_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "gemini-3.8-flash" }));

  const real = parseEnv({ CONVERSATION_PROVIDER: "GEMINI", GEMINI_API_KEY: "clave-ficticia", GEMINI_MODEL: "gemini-3.8-flash" });
  assert.equal(real.CONVERSATION_PROVIDER, "GEMINI");
  assert.equal(real.GEMINI_MODEL, "gemini-3.8-flash");
  assert.equal(real.GEMINI_TIMEOUT_MS, PROVIDER_TIMEOUT_DEFAULT_MS);
});

test("timeout del proveedor queda por debajo del arrendamiento", () => {  for (const GEMINI_TIMEOUT_MS of ["0", "4999", "120001", "abc", "3.5"]) {
    assert.throws(() => parseEnv({ GEMINI_TIMEOUT_MS }));
  }
  assert.equal(parseEnv({ GEMINI_TIMEOUT_MS: "45000" }).GEMINI_TIMEOUT_MS, 45_000);
  // El valor predeterminado debe ser válido frente al arrendamiento vigente.
  assert.doesNotThrow(() => assertTimeoutBelowLease(PROVIDER_TIMEOUT_DEFAULT_MS, REPLY_LEASE_MS));
  assert.throws(() => assertTimeoutBelowLease(REPLY_LEASE_MS, REPLY_LEASE_MS));
  assert.throws(() => assertTimeoutBelowLease(REPLY_LEASE_MS + 1, REPLY_LEASE_MS));
});

test("el correo se habilita solo con configuración completa", () => {  const off = parseEnv({});
  assert.equal(off.emailConfigured, false);
  assert.equal(off.EMAIL_FROM_NAME, "NeuroTalk");
  assert.equal(off.BREVO_API_KEY, undefined);

  assert.throws(() => parseEnv({ BREVO_API_KEY: "clave-ficticia" }), /se configuran juntas/);
  assert.throws(() => parseEnv({ EMAIL_FROM_ADDRESS: "correo@example.test" }), /se configuran juntas/);
  assert.throws(() => parseEnv({ APP_WEB_URL: "https://neurotalk.vercel.app" }), /se configuran juntas/);
  assert.throws(() => parseEnv({ BREVO_API_KEY: "clave-ficticia", EMAIL_FROM_ADDRESS: "no-es-correo", APP_WEB_URL: "https://neurotalk.vercel.app" }));
  assert.throws(() => parseEnv({ BREVO_API_KEY: "clave-ficticia", EMAIL_FROM_ADDRESS: "correo@example.test", APP_WEB_URL: "https://neurotalk.vercel.app/" }));
  assert.throws(() => parseEnv({ BREVO_API_KEY: "clave-ficticia", EMAIL_FROM_ADDRESS: "correo@example.test", APP_WEB_URL: "/app" }));

  const on = parseEnv({ BREVO_API_KEY: "clave-ficticia", EMAIL_FROM_ADDRESS: "Correo@Example.test",
    EMAIL_FROM_NAME: "NeuroTalk Beta", APP_WEB_URL: "https://neurotalk.vercel.app" });
  assert.equal(on.emailConfigured, true);
  assert.equal(on.EMAIL_FROM_ADDRESS, "correo@example.test");
  assert.equal(on.EMAIL_FROM_NAME, "NeuroTalk Beta");
});

test("la confianza en el proxy está desactivada por defecto", async () => {
  const off = parseEnv({ NODE_ENV: "test" });
  assert.equal(off.TRUST_PROXY, false);
  assert.equal(createApp(off).get("trust proxy"), false);
  assert.throws(() => parseEnv({ TRUST_PROXY: "si" }));

  const on = parseEnv({ NODE_ENV: "test", TRUST_PROXY: "true" });
  assert.equal(on.TRUST_PROXY, true);
  assert.equal(createApp(on).get("trust proxy"), true);
});
