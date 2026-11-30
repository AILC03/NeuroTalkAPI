import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { PracticeService } from "../src/practices/service.js";
import { ScenarioService } from "../src/scenarios/service.js";
import { seedScenarios } from "../src/scenarios/seed.js";
import { StatisticsService } from "../src/statistics/service.js";
import request from "supertest";
import { AuthService } from "../src/auth/service.js";
import { signAccess } from "../src/auth/security.js";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";

const url = process.env.TEST_DATABASE_URL;
test("estadísticas sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  const ids: string[] = [];
  try {
    await seedScenarios(db);
    const user = await db.user.create({ data: { email: `stats-${randomUUID()}@example.test`, displayName: "Prueba ficticia", passwordHash: "not-a-real-hash" } });
    ids.push(user.id);
    await db.userConsent.createMany({ data: [
      { userId: user.id, type: "PRIVACY_NOTICE", policyVersion: "beta-1" },
      { userId: user.id, type: "AI_PROCESSING", policyVersion: "beta-1" },
      { userId: user.id, type: "ADULT_DECLARATION", policyVersion: "beta-1" },
    ] });
    const scenarios = new ScenarioService(db);
    const interview = (await scenarios.list({})).items.find((item) => item.title === "Entrevista de trabajo")!;

    let now = new Date("2026-11-29T18:00:00.000Z");
    const simulated = new PracticeService(db, undefined, () => now);
    const real = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
      async generate() { return "Respuesta ficticia."; } }, () => now);
    const statistics = new StatisticsService(db, () => now);

    // Crea una práctica con `seconds` de actividad controlada y la finaliza.
    const create = async (service: PracticeService, messages: number, seconds = 0) => {
      const created = await service.create(user.id, {
        clientRequestId: randomUUID(), scenarioId: interview.id, difficulty: "MEDIUM", customContext: {} });
      for (let index = 0; index < messages; index += 1) {
        await service.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: `Mensaje ${index}` });
      }
      now = new Date(now.getTime() + seconds * 1_000);
      await service.finish(user.id, created.practice.id);
      now = new Date(now.getTime() + 1_000);
      return created.practice.id;
    };

    const clear = () => db.practiceSession.deleteMany({ where: { userId: { in: ids } } });

    await suite.test("suma solo prácticas elegibles y calcula segundos sin pausas", async () => {
      await clear();
      await create(simulated, 1, 120);
      // Práctica sin participación: no cuenta.
      const empty = await simulated.create(user.id, { clientRequestId: randomUUID(), scenarioId: interview.id, difficulty: "EASY", customContext: {} });
      await simulated.finish(user.id, empty.practice.id);
      now = new Date(now.getTime() + 1_000);
      await create(real, 1, 60);

      const result = await statistics.get(user.id, { provider: "SIMULATED" });
      assert.equal(result.provider, "SIMULATED");
      assert.equal(result.totals.practices, 1);
      assert.equal(result.totals.seconds, 120);
      assert.equal(result.period.timeZone, "America/Tijuana");
      assert.match(result.eligibleDefinition, /al menos un mensaje/);
    });

    await suite.test("excluye prácticas eliminadas y no mezcla proveedores", async () => {
      await clear();
      const removed = await create(simulated, 1, 30);
      await db.practiceSession.delete({ where: { id: removed } });
      await create(real, 1, 45);

      const simulatedTotals = await statistics.get(user.id, { provider: "SIMULATED" });
      const realTotals = await statistics.get(user.id, { provider: "GEMINI" });
      assert.equal(simulatedTotals.totals.practices, 0);
      assert.deepEqual(simulatedTotals.totals, { practices: 0, seconds: 0 });
      assert.equal(realTotals.totals.practices, 1);
      assert.equal(realTotals.totals.seconds, 45);
    });

    await suite.test("agrupa actividad por día local y distribuye por categoría y dificultad", async () => {
      await clear();
      now = new Date("2026-11-29T18:00:00.000Z");
      await create(simulated, 1, 60);
      const teacher = (await scenarios.list({ category: "ACADEMIC" })).items[0]!;
      now = new Date("2026-11-30T18:00:00.000Z");
      const created = await simulated.create(user.id, { clientRequestId: randomUUID(), scenarioId: teacher.id, difficulty: "EASY", customContext: {} });
      await simulated.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Hola" });
      now = new Date(now.getTime() + 90_000);
      await simulated.finish(user.id, created.practice.id);
      now = new Date(now.getTime() + 1_000);

      const result = await statistics.get(user.id, { provider: "SIMULATED" });
      assert.deepEqual(result.activity.map((day) => [day.date, day.practices, day.seconds]), [
        ["2026-11-29", 1, 60],
        ["2026-11-30", 1, 90],
      ]);
      assert.deepEqual(result.byCategory.map((item) => [item.category, item.practices]), [["ACADEMIC", 1], ["WORK", 1]]);
      assert.deepEqual(result.byDifficulty.map((item) => [item.difficulty, item.practices]), [["EASY", 1], ["MEDIUM", 1]]);
    });

    await suite.test("escenario frecuente y empate explícito", async () => {
      await clear();
      now = new Date("2026-11-29T18:00:00.000Z");
      await create(simulated, 1, 30);
      await create(simulated, 1, 30);
      const single = await statistics.get(user.id, { provider: "SIMULATED" });
      assert.equal(single.frequentScenario?.title, "Entrevista de trabajo");
      assert.equal(single.frequentScenario?.practices, 2);
      assert.equal(single.frequentScenarioTie, false);

      const teacher = (await scenarios.list({ category: "ACADEMIC" })).items[0]!;
      await clear();
      await create(simulated, 1, 30);
      const created = await simulated.create(user.id, { clientRequestId: randomUUID(), scenarioId: teacher.id, difficulty: "EASY", customContext: {} });
      await simulated.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: "Hola" });
      await simulated.finish(user.id, created.practice.id);
      now = new Date(now.getTime() + 1_000);

      const tied = await statistics.get(user.id, { provider: "SIMULATED" });
      assert.equal(tied.frequentScenario?.practices, 1);
      assert.equal(tied.frequentScenarioTie, true);
      // El desempate es alfabético y estable: se elige el título menor.
      assert.equal(tied.frequentScenario?.title,
        [interview.title, teacher.title].sort((left, right) => left.localeCompare(right))[0]);
    });

    await suite.test("rutas REST de estadísticas validan sesión y proveedor", async () => {
      await clear();
      now = new Date("2026-11-29T18:00:00.000Z");
      await create(simulated, 1, 60);
      const secret = "test-http-secret-at-least-32-characters";
      const auth = new AuthService(db, secret);
      const session = await db.authSession.create({ data: { userId: user.id, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3_600_000) } });
      const token = signAccess(user.id, session.id, secret);
      const app = createApp(parseEnv({ NODE_ENV: "test" }), auth, {
        scenarios, practices: simulated, feedback: null, statistics });
      await request(app).get("/api/v1/statistics?provider=SIMULATED").expect(401);
      await request(app).get("/api/v1/statistics").set("Authorization", `Bearer ${token}`).expect(400);
      await request(app).get("/api/v1/statistics?provider=OPENAI").set("Authorization", `Bearer ${token}`).expect(400);
      const response = await request(app).get("/api/v1/statistics?provider=SIMULATED").set("Authorization", `Bearer ${token}`).expect(200);
      assert.equal(response.body.provider, "SIMULATED");
      assert.equal(response.body.totals.practices, 1);
      assert.equal(response.body.period.timeZone, "America/Tijuana");
      assert.match(response.body.eligibleDefinition, /finalizada/);
      await request(app).get("/api/v1/statistics?provider=SIMULATED&from=2026-05-02&to=2026-05-01")
        .set("Authorization", `Bearer ${token}`).expect(400);
    });

    await suite.test("historial y estadísticas coinciden para el mismo filtro", async () => {
      await clear();
      now = new Date("2026-11-29T18:00:00.000Z");
      await create(simulated, 1, 60);
      await create(simulated, 2, 30);
      await create(real, 1, 20);
      const history = await simulated.list(user.id, { provider: "SIMULATED", status: "COMPLETED", limit: 50 });
      const stats = await statistics.get(user.id, { provider: "SIMULATED" });
      assert.equal(history.items.length, stats.totals.practices);
      assert.equal(history.items.every((item) => item.provider === "SIMULATED"), true);
      assert.equal(history.items.every((item) => item.hasFeedback === false), true);
      assert.equal(stats.totals.seconds, 90);
    });

    await suite.test("sin datos devuelve ceros y no inventa métricas", async () => {
      const result = await statistics.get(user.id, { provider: "GEMINI", from: "2020-01-01", to: "2020-02-01" });
      assert.deepEqual(result.totals, { practices: 0, seconds: 0 });
      assert.deepEqual(result.activity, []);
      assert.deepEqual(result.byCategory, []);
      assert.deepEqual(result.byDifficulty, []);
      assert.equal(result.frequentScenario, null);
      assert.equal(result.frequentScenarioTie, false);
    });
  } finally {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
