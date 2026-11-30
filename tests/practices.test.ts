import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { createDatabase } from "../src/db/client.js";
import { seedScenarios } from "../src/scenarios/seed.js";
import { ScenarioService } from "../src/scenarios/service.js";
import { PracticeService } from "../src/practices/service.js";
import { SimulatedProvider, ProviderError, type ConversationProvider } from "../src/conversation/provider.js";
import { configurationSchema, snapshotSchema } from "../src/scenarios/configuration.js";
import { messageInput } from "../src/practices/routes.js";
import { AuthService } from "../src/auth/service.js";
import { signAccess } from "../src/auth/security.js";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { REPLY_LEASE_MS } from "../src/config/limits.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => { resolve = complete; });
  return { promise, resolve };
}

test("validación de mensajes cuenta puntos Unicode y no acepta campos privilegiados", () => {
  assert.equal(messageInput.safeParse({ clientMessageId: randomUUID(), content: "😀".repeat(2000) }).success, true);
  assert.equal(messageInput.safeParse({ clientMessageId: randomUUID(), content: "😀".repeat(2001) }).success, false);
  assert.equal(messageInput.safeParse({ clientMessageId: randomUUID(), content: "   " }).success, false);
  assert.equal(messageInput.safeParse({ clientMessageId: randomUUID(), content: "hola", role: "ASSISTANT" }).success, false);
});

const url = process.env.TEST_DATABASE_URL;
test("módulos de escenarios y prácticas sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  const target = new URL(url);
  assert.match(target.pathname, /_test$/i);
  if (process.env.DATABASE_URL) {
    const dev = new URL(process.env.DATABASE_URL);
    assert.ok(target.hostname.toLowerCase() !== dev.hostname.toLowerCase() || (target.port || "5432") !== (dev.port || "5432") || target.pathname !== dev.pathname);
  }
  const db = createDatabase(url);
  const ids: string[] = [];
  try {
    await seedScenarios(db);
    const user = await db.user.create({ data: { email: `practices-${randomUUID()}@example.test`, displayName: "Prueba de módulos", passwordHash: "not-a-real-login-hash" } });
    const other = await db.user.create({ data: { email: `other-${randomUUID()}@example.test`, displayName: "Otra cuenta ficticia", passwordHash: "not-a-real-login-hash" } });
    ids.push(user.id, other.id);
    // Consentimiento de IA vigente para las prácticas con proveedor real.
    await db.userConsent.createMany({ data: [
      { userId: user.id, type: "PRIVACY_NOTICE", policyVersion: "beta-1" },
      { userId: user.id, type: "AI_PROCESSING", policyVersion: "beta-1" },
      { userId: user.id, type: "ADULT_DECLARATION", policyVersion: "beta-1" },
    ] });
    const scenarios = new ScenarioService(db);
    const catalog = await scenarios.list({});
    const interview = catalog.items.find((item) => item.title === "Entrevista de trabajo")!;
    const teacher = catalog.items.find((item) => item.title === "Solicitar ayuda a un profesor")!;
    const service = new PracticeService(db);
    const input = (scenarioId = interview.id) => ({ clientRequestId: randomUUID(), scenarioId, difficulty: "MEDIUM" as const, customContext: {} });
    const clear = () => db.practiceSession.deleteMany({ where: { userId: { in: ids } } });

    await suite.test("catálogo idempotente: nueve escenarios, filtros y sin guiones internos", async () => {
      await seedScenarios(db);
      assert.equal(catalog.items.length, 9);
      assert.equal(await db.scenarioVersion.count(), 9);
      assert.equal((await scenarios.list({ category: "WORK" })).items.length, 3);
      assert.equal((await scenarios.list({ search: "ENTREVISTA" })).items.length, 1);
      assert.equal("configuration" in interview, false);
      assert.equal("passwordHash" in interview, false);
      assert.equal((await scenarios.get(teacher.id)).initiator, "USER");
      await assert.rejects(scenarios.get(randomUUID()), { status: 404 });
    });

    await suite.test("creación idempotente, contexto por defecto y rol inicial", async () => {
      const body = input();
      const first = await service.create(user.id, body);
      const second = await service.create(user.id, body);
      assert.equal(first.created, true); assert.equal(second.created, false);
      assert.equal(first.practice.id, second.practice.id);
      assert.equal(first.practice.messageCount, 1);
      assert.equal(first.practice.latestReply?.status, "READY");
      assert.equal(first.practice.provider, "SIMULATED");
      assert.equal(first.practice.providerModel, null);
      await assert.rejects(service.create(user.id, { ...body, difficulty: "HARD" }), { code: "IDEMPOTENCY_CONFLICT" });
      await assert.rejects(service.create(user.id, { ...input(), customContext: { unknown: "dato" } }), { status: 400 });
      const ownStart = await service.create(user.id, input(teacher.id));
      assert.equal(ownStart.practice.messageCount, 0);
      await clear();
    });

    await suite.test("persiste proveedor y modelo del adaptador que generó la práctica", async () => {
      const real = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.8-flash",
        async generate() { return "Respuesta de prueba"; } });
      const created = await real.create(user.id, input());
      assert.equal(created.practice.provider, "GEMINI");
      assert.equal(created.practice.providerModel, "gemini-3.8-flash");
      const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: created.practice.id } });
      assert.equal(stored.provider, "GEMINI");
      assert.equal(stored.providerModel, "gemini-3.8-flash");
      await clear();
    });

    await suite.test("el fallo técnico responde con simulador identificado", async () => {
      const failing = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { throw new ProviderError("QUOTA"); } });
      const created = await failing.create(user.id, input());
      assert.equal(created.practice.latestReply?.status, "READY");
      assert.equal(created.practice.latestReply?.provider, "SIMULATED");
      assert.equal(created.practice.latestReply?.fallbackReason, "QUOTA");
      const messages = await failing.messages(user.id, created.practice.id, 20);
      assert.equal(messages.items.length, 1);
      assert.equal(messages.items[0]!.role, "ASSISTANT");
      await clear();
    });

    await suite.test("el bloqueo de seguridad no se sustituye por el simulador", async () => {
      const blocked = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { throw new ProviderError("BLOCKED"); } });
      const created = await blocked.create(user.id, input());
      assert.equal(created.practice.latestReply?.status, "FAILED");
      assert.equal(created.practice.latestReply?.errorCode, "BLOCKED");
      assert.equal(created.practice.status, "ACTIVE");
      const messages = await blocked.messages(user.id, created.practice.id, 20);
      assert.equal(messages.items.length, 0);
      await clear();
    });

    await suite.test("tres respaldos consecutivos degradan la práctica y dejan de llamar al proveedor", async () => {
      let calls = 0;
      const failing = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { calls += 1; throw new ProviderError("RATE_LIMIT"); } });
      const created = await failing.create(user.id, input());
      assert.equal(created.practice.fallbackMode, false);
      await failing.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Primera" });
      await failing.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Segunda" });
      const degraded = await failing.get(user.id, created.practice.id);
      assert.equal(degraded.fallbackMode, true);
      const before = calls;
      await failing.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Tercera" });
      assert.equal(calls, before, "una práctica degradada no debe volver a llamar al proveedor");
      const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: created.practice.id } });
      assert.equal(stored.fallbackMode, true);
      assert.ok(stored.fallbackAt);
      const latest = await db.replyOperation.findFirstOrThrow({ where: { sessionId: created.practice.id }, orderBy: { createdAt: "desc" } });
      assert.equal(latest.fallbackReason, "DEGRADED");
      await clear();
    });

    await suite.test("un respaldo aislado vuelve a intentar el proveedor real", async () => {
      let calls = 0;
      const flaky = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { calls += 1; if (calls === 1) throw new ProviderError("TIMEOUT"); return "Respuesta real."; } });
      const created = await flaky.create(user.id, input());
      assert.equal(created.practice.latestReply?.provider, "SIMULATED");
      await flaky.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Hola de nuevo" });
      const latest = await db.replyOperation.findFirstOrThrow({ where: { sessionId: created.practice.id }, orderBy: { createdAt: "desc" } });
      assert.equal(latest.provider, "GEMINI");
      assert.equal(latest.fallbackReason, null);
      assert.equal(latest.model, "gemini-3.5-flash-lite");
      assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id: created.practice.id } })).fallbackMode, false);
      await clear();
    });

    await suite.test("límite de cinco prácticas bajo creación concurrente", async () => {
      await Promise.all(Array.from({ length: 4 }, () => service.create(user.id, input(teacher.id))));
      const attempts = await Promise.allSettled([service.create(user.id, input()), service.create(user.id, input())]);
      assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
      assert.equal(await db.practiceSession.count({ where: { userId: user.id } }), 5);
      const first = await db.practiceSession.findFirstOrThrow({ where: { userId: user.id } });
      await service.finish(user.id, first.id);
      await service.create(user.id, input());
      await clear();
    });

    await suite.test("mensajes idempotentes, aviso al 25, cierre al 30 y paginación", async () => {
      const practice = (await service.create(user.id, input())).practice;
      let lastKey = "";
      for (let turn = 1; turn <= 30; turn++) {
        const key = randomUUID(); lastKey = key;
        const accepted = await service.send(user.id, practice.id, { clientMessageId: key, content: `Ejemplo ficticio del turno ${turn}` });
        assert.equal(accepted.practice.userMessageCount, turn);
        assert.equal(accepted.practice.limitWarning, turn >= 25);
        const repeated = await service.send(user.id, practice.id, { clientMessageId: key, content: `Ejemplo ficticio del turno ${turn}` });
        assert.equal(repeated.message.id, accepted.message.id);
      }
      const final = await service.get(user.id, practice.id);
      assert.equal(final.status, "COMPLETED"); assert.equal(final.messageCount, 61);
      assert.equal(final.finishReason, "MESSAGE_LIMIT"); assert.equal(final.feedbackStatus, "NOT_AVAILABLE");
      await assert.rejects(service.send(user.id, practice.id, { clientMessageId: lastKey, content: "otro contenido" }), { code: "IDEMPOTENCY_CONFLICT" });
      await assert.rejects(service.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "mensaje 31" }), { code: "PRACTICE_CLOSED" });
      const page = await service.messages(user.id, practice.id, 10);
      const next = await service.messages(user.id, practice.id, 10, Number(page.nextCursor));
      assert.equal(page.items.length, 10); assert.equal(next.items[0]!.sequence, 11);
      const result = await service.result(user.id, practice.id);
      assert.equal(result.feedback, null); assert.match(result.notice, /no está disponible para prácticas simuladas/);
      await clear();
    });

    await suite.test("pausas no suman tiempo y la inactividad se corta en 15 minutos", async () => {
      let now = new Date();
      const timed = new PracticeService(db, new SimulatedProvider(), () => now);
      const practice = (await timed.create(user.id, input(teacher.id))).practice;
      now = new Date(now.getTime() + 10_000);
      assert.equal((await timed.pause(user.id, practice.id, "USER_REQUEST")).practiceDurationSeconds, 10);
      now = new Date(now.getTime() + 3_600_000);
      assert.equal((await timed.get(user.id, practice.id)).practiceDurationSeconds, 10);
      await timed.resume(user.id, practice.id);
      now = new Date(now.getTime() + 5_000);
      assert.equal((await timed.finish(user.id, practice.id)).practiceDurationSeconds, 15);
      const idle = (await timed.create(user.id, input(teacher.id))).practice;
      now = new Date(now.getTime() + 3_600_000);
      const paused = await timed.get(user.id, idle.id);
      assert.equal(paused.status, "PAUSED"); assert.equal(paused.pauseReason, "INACTIVITY");
      assert.equal(paused.practiceDurationSeconds, 900);
      await assert.rejects(timed.send(user.id, idle.id, { clientMessageId: randomUUID(), content: "hola" }), { code: "PRACTICE_PAUSED" });
      await clear();
    });

    await suite.test("propietario: lecturas, mutaciones y operaciones ajenas dan 404", async () => {
      const practice = (await service.create(user.id, input())).practice;
      const operation = practice.latestReply!.id;
      for (const action of [() => service.get(other.id, practice.id), () => service.messages(other.id, practice.id, 20),
        () => service.pause(other.id, practice.id, "USER_REQUEST"), () => service.resume(other.id, practice.id),
        () => service.finish(other.id, practice.id), () => service.remove(other.id, practice.id),
        () => service.reply(other.id, practice.id, operation), () => service.retry(other.id, practice.id, operation),
        () => service.send(other.id, practice.id, { clientMessageId: randomUUID(), content: "hola" })]) await assert.rejects(action(), { status: 404 });
      assert.equal((await service.list(other.id, { limit: 20 })).items.length, 0);
      await clear();
    });

    await suite.test("respuesta pendiente bloquea otro envío; pausar no descarta la respuesta", async () => {
      const entered = deferred<void>(); const release = deferred<void>();
      const slow = new PracticeService(db, { async generate() { entered.resolve(); await release.promise; return "Respuesta de prueba"; } });
      const practice = (await slow.create(user.id, input(teacher.id))).practice;
      const task = slow.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Tengo una duda" });
      await entered.promise;
      await assert.rejects(slow.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Otro turno" }), { code: "REPLY_PENDING" });
      await slow.pause(user.id, practice.id, "USER_REQUEST");
      release.resolve();
      const result = await task;
      assert.equal(result.practice.status, "PAUSED"); assert.equal(result.practice.messageCount, 2);
      await clear();
    });

    await suite.test("fallo y reintento no duplican el USER ni la respuesta", async () => {
      let attempts = 0;
      const failing = new PracticeService(db, { async generate() { if (++attempts === 1) throw new Error("private-provider-body"); return "Respuesta recuperada"; } });
      const practice = (await failing.create(user.id, input(teacher.id))).practice;
      const sent = await failing.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Mi duda" });
      assert.equal(sent.practice.latestReply?.status, "FAILED");
      const reply = await failing.retry(user.id, practice.id, sent.replyOperationId);
      assert.equal(reply.status, "READY");
      await failing.retry(user.id, practice.id, sent.replyOperationId);
      assert.equal((await failing.get(user.id, practice.id)).messageCount, 2);
      assert.equal((await failing.get(user.id, practice.id)).userMessageCount, 1);
      assert.equal(attempts, 2);
      await clear();
    });

    await suite.test("cierre mientras se genera pasa por CLOSING y finaliza sin perder respuesta", async () => {
      const entered = deferred<void>(); const release = deferred<void>();
      const slow = new PracticeService(db, { async generate() { entered.resolve(); await release.promise; return "Respuesta final"; } });
      const practice = (await slow.create(user.id, input(teacher.id))).practice;
      const task = slow.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Mi duda" });
      await entered.promise;
      assert.equal((await slow.finish(user.id, practice.id)).status, "CLOSING");
      release.resolve(); await task;
      assert.equal((await slow.get(user.id, practice.id)).status, "COMPLETED");
      await clear();
    });

    await suite.test("arrendamiento vencido y respuesta tardía no generan duplicados", async () => {
      const entered = deferred<void>(); const release = deferred<void>();
      let now = new Date(); let attempts = 0;
      const provider: ConversationProvider = { async generate() { if (++attempts === 1) { entered.resolve(); await release.promise; return "Respuesta tardía"; } return "Respuesta vigente"; } };
      const recoverable = new PracticeService(db, provider, () => now);
      const practice = (await recoverable.create(user.id, input(teacher.id))).practice;
      const task = recoverable.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Mi duda" });
      await entered.promise;
      now = new Date(now.getTime() + REPLY_LEASE_MS + 1_000);
      const expired = await recoverable.get(user.id, practice.id);
      assert.equal(expired.latestReply?.status, "FAILED");
      await recoverable.retry(user.id, practice.id, expired.latestReply!.id);
      release.resolve(); await task;
      const messages = await recoverable.messages(user.id, practice.id, 20);
      assert.equal(messages.items.length, 2); assert.equal(messages.items[1]!.content, "Respuesta vigente");
      await clear();
    });

    await suite.test("borrar durante generación elimina cascadas y no resucita datos", async () => {
      const entered = deferred<void>(); const release = deferred<void>();
      const slow = new PracticeService(db, { async generate() { entered.resolve(); await release.promise; return "Respuesta tardía"; } });
      const practice = (await slow.create(user.id, input(teacher.id))).practice;
      const task = slow.send(user.id, practice.id, { clientMessageId: randomUUID(), content: "Mi duda" }).then(() => null, (error: unknown) => error);
      await entered.promise;
      await slow.remove(user.id, practice.id); release.resolve();
      const error = await task;
      assert.ok(error && typeof error === "object" && "status" in error && error.status === 404);
      assert.equal(await db.message.count({ where: { sessionId: practice.id } }), 0);
      assert.equal(await db.replyOperation.count({ where: { sessionId: practice.id } }), 0);
      assert.equal(await db.practiceActivity.count({ where: { sessionId: practice.id } }), 0);
      await clear();
    });

    await suite.test("práctica conserva versión original al publicar otra", async () => {
      const version = await db.scenarioVersion.findUniqueOrThrow({ where: { id: teacher.versionId } });
      const { id: _id, scenarioId: _scenarioId, createdAt: _createdAt, ...data } = version;
      const temporary = await db.scenario.create({ data: { key: `test-${randomUUID()}`, versions: { create: { ...data, configuration: configurationSchema.parse(data.configuration) } } } });
      try {
        const original = (await service.create(user.id, input(temporary.id))).practice;
        await db.scenarioVersion.create({ data: { ...data, scenarioId: temporary.id, version: 2, title: "Título nuevo de prueba", configuration: configurationSchema.parse(data.configuration) } });
        assert.equal((await service.get(user.id, original.id)).scenarioTitle, version.title);
        assert.equal((await scenarios.get(temporary.id)).title, "Título nuevo de prueba");
      } finally {
        await clear();
        await db.scenarioVersion.deleteMany({ where: { scenarioId: temporary.id } });
        await db.scenario.delete({ where: { id: temporary.id } });
      }
    });

    await suite.test("filtros de historial por proveedor, fechas y feedback", async () => {
      const real = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { return "Respuesta ficticia."; } });
      const simulated = await service.create(user.id, input());
      await service.send(user.id, simulated.practice.id, { clientMessageId: randomUUID(), content: "Hola" });
      await service.finish(user.id, simulated.practice.id);
      const gemini = await real.create(user.id, input());
      await real.send(user.id, gemini.practice.id, { clientMessageId: randomUUID(), content: "Hola" });
      await real.finish(user.id, gemini.practice.id);

      const onlyGemini = await service.list(user.id, { provider: "GEMINI", limit: 20 });
      assert.equal(onlyGemini.items.length, 1);
      assert.equal(onlyGemini.items[0]!.id, gemini.practice.id);
      assert.equal(onlyGemini.items[0]!.hasFeedback, false);

      const profile = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { timeZone: true } });
      const localToday = new Intl.DateTimeFormat("en-CA", { timeZone: profile.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const withRange = await service.list(user.id, { from: localToday, limit: 20 });
      assert.ok(withRange.items.length >= 2);
      const past = await service.list(user.id, { from: "2020-01-01", to: "2020-01-02", limit: 20 });
      assert.equal(past.items.length, 0);
      await assert.rejects(service.list(user.id, { from: "2026-05-02", to: "2026-05-01", limit: 20 }), { status: 400 });
      await clear();
    });

    await suite.test("rutas REST usan PostgreSQL y no exponen snapshot interno", async () => {
      const secret = "test-http-secret-at-least-32-characters";
      const auth = new AuthService(db, secret);
      const authSession = await db.authSession.create({ data: { userId: user.id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3_600_000) } });
      const token = signAccess(user.id, authSession.id, secret);
      const app = createApp(parseEnv({ NODE_ENV: "test" }), auth, { scenarios, practices: service });
      await request(app).get("/api/v1/scenarios").expect(401);
      await request(app).get("/api/v1/scenarios?category=WORK").set("Authorization", `Bearer ${token}`).expect(200);
      const created = await request(app).post("/api/v1/practices").set("Authorization", `Bearer ${token}`).send(input()).expect(201);
      assert.equal("scenarioSnapshot" in created.body, false);
      const id: string = created.body.id;
      const sent = await request(app).post(`/api/v1/practices/${id}/messages`).set("Authorization", `Bearer ${token}`)
        .send({ clientMessageId: randomUUID(), content: "Ejemplo ficticio" }).expect(202);
      assert.equal(sent.body.practice.userMessageCount, 1);
      assert.equal(sent.body.practice.provider, "SIMULATED");
      assert.equal(sent.body.practice.providerModel, null);
      assert.equal(sent.body.practice.fallbackMode, false);
      const messages = await request(app).get(`/api/v1/practices/${id}/messages`).set("Authorization", `Bearer ${token}`).expect(200);
      const assistant = messages.body.items.filter((item: { role: string }) => item.role === "ASSISTANT");
      assert.ok(assistant.length > 0);
      assert.equal(assistant.at(-1).provider, "SIMULATED");
      assert.equal(assistant.at(-1).fallbackReason, null);
      assert.equal(messages.body.items.find((item: { role: string }) => item.role === "USER").provider, null);
      await request(app).post(`/api/v1/practices/${id}/messages`).set("Authorization", `Bearer ${token}`)
        .send({ clientMessageId: randomUUID(), content: "hola", role: "ASSISTANT" }).expect(400);
      await request(app).post(`/api/v1/practices/${id}/finish`).set("Authorization", `Bearer ${token}`).expect(200);
      await request(app).delete(`/api/v1/practices/${id}`).set("Authorization", `Bearer ${token}`).expect(204);
      await request(app).get(`/api/v1/practices/${id}`).set("Authorization", `Bearer ${token}`).expect(404);
      await clear();
    });
  } finally {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
