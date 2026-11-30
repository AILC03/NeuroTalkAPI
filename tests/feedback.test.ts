import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { PracticeService } from "../src/practices/service.js";
import { ScenarioService } from "../src/scenarios/service.js";
import { seedScenarios } from "../src/scenarios/seed.js";
import { FeedbackService } from "../src/feedback/service.js";
import type { FeedbackProvider } from "../src/feedback/gemini.js";
import { ProviderError } from "../src/conversation/provider.js";
import { RUBRIC_VERSION } from "../src/feedback/rubric.js";

const url = process.env.TEST_DATABASE_URL;
test("retroalimentación sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  const target = new URL(url);
  assert.match(target.pathname, /_test$/i);
  if (process.env.DATABASE_URL) {
    const dev = new URL(process.env.DATABASE_URL);
    assert.ok(target.hostname.toLowerCase() !== dev.hostname.toLowerCase()
      || (target.port || "5432") !== (dev.port || "5432") || target.pathname !== dev.pathname);
  }
  const db = createDatabase(url);
  const ids: string[] = [];
  try {
    await seedScenarios(db);
    const user = await db.user.create({ data: { email: `feedback-${randomUUID()}@example.test`, displayName: "Prueba ficticia", passwordHash: "not-a-real-hash" } });
    ids.push(user.id);
    const scenarios = new ScenarioService(db);
    const catalog = await scenarios.list({});
    const interview = catalog.items.find((item) => item.title === "Entrevista de trabajo")!;
    const practices = new PracticeService(db);
    // Las prácticas de feedback deben declarar proveedor real; el generador es falso.
    const real = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
      async generate() { return "Respuesta ficticia del personaje."; } });

    const answered = (summary: string) => ({
      summary,
      strengths: [{ text: "Usaste una fórmula de cortesía.", evidence: "Mensaje 0: Buenos días" }],
      practiceAreas: [{ text: "Puedes cerrar con una pregunta.", evidence: "Mensaje 2: gracias" }],
      suggestion: "Cierra preguntando por los siguientes pasos.",
    });

    const provider = (impl: FeedbackProvider["generate"]): FeedbackProvider => ({ model: "gemini-3.5-flash-lite", generate: impl });

    async function completed(userMessages: number) {
      const created = await real.create(user.id, { clientRequestId: randomUUID(), scenarioId: interview.id, difficulty: "MEDIUM", customContext: {} });
      const contents = ["Mensaje 0: Buenos días", "Mensaje 1: tengo experiencia", "Mensaje 2: gracias"];
      for (let index = 0; index < userMessages; index += 1) {
        await real.send(user.id, created.practice.id, { clientMessageId: randomUUID(), content: contents[index] ?? `Mensaje ${index}` });
      }
      await real.finish(user.id, created.practice.id);
      return created.practice.id;
    }

    const clear = () => db.practiceSession.deleteMany({ where: { userId: { in: ids } } });

    await suite.test("sin participación suficiente no se llama al proveedor", async () => {
      let calls = 0;
      const service = new FeedbackService(db, provider(async () => { calls += 1; return answered("x"); }));
      const id = await completed(2);
      const result = await service.request(user.id, id);
      assert.equal(result.status, "INSUFFICIENT");
      assert.equal(calls, 0);
      await clear();
    });

    await suite.test("genera feedback con evidencia y versiones", async () => {
      const service = new FeedbackService(db, provider(async () => answered("Conversación cordial.")));
      const id = await completed(3);
      const result = await service.request(user.id, id);
      assert.equal(result.status, "READY");
      assert.equal(result.strengths?.length, 1);
      assert.equal(result.fallbackUsed, false);
      const stored = await db.feedback.findUniqueOrThrow({ where: { sessionId: id } });
      assert.equal(stored.rubricVersion, RUBRIC_VERSION);
      assert.equal(stored.promptVersion, "feedback-1");
      assert.equal(stored.model, "gemini-3.5-flash-lite");
      assert.equal((await db.practiceSession.findUniqueOrThrow({ where: { id } })).feedbackStatus, "READY");
      await clear();
    });

    await suite.test("repetir la solicitud no vuelve a llamar al proveedor", async () => {
      let calls = 0;
      const service = new FeedbackService(db, provider(async () => { calls += 1; return answered("Primera."); }));
      const id = await completed(3);
      await service.request(user.id, id);
      const again = await service.request(user.id, id);
      assert.equal(again.status, "READY");
      assert.equal(calls, 1);
      await clear();
    });

    await suite.test("solicitudes concurrentes generan un solo resultado", async () => {
      let calls = 0;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const service = new FeedbackService(db, provider(async () => { calls += 1; await gate; return answered("Concurrente."); }));
      const id = await completed(3);
      const first = service.request(user.id, id);
      const second = service.request(user.id, id);
      release();
      const results = await Promise.all([first, second]);
      assert.equal(calls, 1);
      assert.equal(await db.feedback.count({ where: { sessionId: id } }), 1);
      assert.ok(results.some((result) => result.status === "READY"));
      await clear();
    });

    await suite.test("un fallo queda recuperable y el reintento no duplica", async () => {
      let calls = 0;
      const service = new FeedbackService(db, provider(async () => {
        calls += 1;
        if (calls === 1) throw new ProviderError("QUOTA");
        return answered("Segundo intento.");
      }));
      const id = await completed(3);
      const failed = await service.request(user.id, id);
      assert.equal(failed.status, "FAILED");
      assert.equal(failed.errorCode, "QUOTA");
      await assert.rejects(service.request(user.id, id), { code: "FEEDBACK_FAILED" });
      const retried = await service.request(user.id, id, { retry: true });
      assert.equal(retried.status, "READY");
      assert.equal(await db.feedback.count({ where: { sessionId: id } }), 1);
      await clear();
    });

    await suite.test("bloqueo de seguridad y salida inválida fallan sin respaldo", async () => {
      const blocked = new FeedbackService(db, provider(async () => { throw new ProviderError("BLOCKED"); }));
      const first = await completed(3);
      assert.equal((await blocked.request(user.id, first)).errorCode, "BLOCKED");

      const invented = new FeedbackService(db, provider(async () => ({
        ...answered("Evidencia inventada."),
        strengths: [{ text: "Usaste cortesía.", evidence: "frase que nunca existió" }],
      })));
      const second = await completed(3);
      assert.equal((await invented.request(user.id, second)).errorCode, "INVALID_OUTPUT");
      assert.equal(await db.feedback.count({ where: { sessionId: second } }), 0);
      await clear();
    });

    await suite.test("práctica no finalizada y simulación se rechazan", async () => {
      const service = new FeedbackService(db, provider(async () => answered("x")));
      const created = await practices.create(user.id, { clientRequestId: randomUUID(), scenarioId: interview.id, difficulty: "MEDIUM", customContext: {} });
      await assert.rejects(service.request(user.id, created.practice.id), { code: "PRACTICE_NOT_COMPLETED" });
      const id = await completed(3);
      await db.practiceSession.update({ where: { id }, data: { provider: "SIMULATED", providerModel: null } });
      await assert.rejects(service.request(user.id, id), { code: "FEEDBACK_NOT_AVAILABLE" });
      await clear();
    });

    await suite.test("marca fallbackUsed cuando la práctica usó respaldo", async () => {
      const service = new FeedbackService(db, provider(async () => answered("Con respaldo.")));
      const id = await completed(3);
      await db.practiceSession.update({ where: { id }, data: { fallbackMode: true, fallbackAt: new Date() } });
      const result = await service.request(user.id, id);
      assert.equal(result.fallbackUsed, true);
      await clear();
    });

    await suite.test("borrar la práctica elimina el feedback", async () => {
      const service = new FeedbackService(db, provider(async () => answered("Para borrar.")));
      const id = await completed(3);
      await service.request(user.id, id);
      assert.equal(await db.feedback.count({ where: { sessionId: id } }), 1);
      await db.practiceSession.delete({ where: { id } });
      assert.equal(await db.feedback.count({ where: { sessionId: id } }), 0);
    });
  } finally {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
