import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import request from "supertest";
import { createDatabase } from "../src/db/client.js";
import { AuthService } from "../src/auth/service.js";
import { hasActiveAiConsent, revokeConsent } from "../src/auth/consents.js";
import { PracticeService } from "../src/practices/service.js";
import { ScenarioService } from "../src/scenarios/service.js";
import { seedScenarios } from "../src/scenarios/seed.js";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { signAccess } from "../src/auth/security.js";
import { PRIVACY_POLICY_VERSION } from "../src/config/limits.js";

const url = process.env.TEST_DATABASE_URL;
const secret = "integration-secret-at-least-32-characters";
const acceptances = { privacyNotice: true, aiProcessing: true, adultDeclaration: true };

test("consentimientos sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  let userId: string | undefined;
  try {
    const auth = new AuthService(db, secret);
    const email = `consents-${randomUUID()}@example.test`;
    const user = await auth.register({ displayName: "Cuenta ficticia", email, password: "original-password-123", acceptances });
    userId = user.id;

    await suite.test("el registro guarda los tres consentimientos con la versión vigente", async () => {
      const rows = await db.userConsent.findMany({ where: { userId: userId! }, orderBy: { type: "asc" } });
      // El orden del enum en PostgreSQL es PRIVACY_NOTICE, AI_PROCESSING, ADULT_DECLARATION.
      assert.deepEqual(rows.map((row) => row.type), ["PRIVACY_NOTICE", "AI_PROCESSING", "ADULT_DECLARATION"]);
      assert.equal(rows.every((row) => row.policyVersion === PRIVACY_POLICY_VERSION), true);
      assert.equal(rows.every((row) => row.revokedAt === null), true);
    });

    await suite.test("el registro exige aceptación explícita", async () => {
      await assert.rejects(auth.register({ displayName: "Sin aceptar", email: `no-${randomUUID()}@example.test`,
        password: "original-password-123", acceptances: { ...acceptances, aiProcessing: false } }), { code: "CONSENT_REQUIRED" });
      assert.equal(await db.user.count({ where: { email: { startsWith: "no-" } } }), 0);
    });

    await suite.test("el perfil lista los consentimientos sin identificadores internos", async () => {
      const profile = await auth.me(userId!);
      assert.equal(profile.consents.length, 3);
      assert.equal("id" in profile.consents[0]!, false);
      assert.equal("userId" in profile.consents[0]!, false);
    });

    await suite.test("sin consentimiento de IA no se crean prácticas reales", async () => {
      await seedScenarios(db);
      const interview = (await new ScenarioService(db).list({})).items.find((item) => item.title === "Entrevista de trabajo")!;
      const real = new PracticeService(db, { name: "GEMINI" as const, model: "gemini-3.5-flash-lite",
        async generate() { return "Respuesta ficticia."; } });
      const simulated = new PracticeService(db);
      const input = () => ({ clientRequestId: randomUUID(), scenarioId: interview.id, difficulty: "MEDIUM" as const, customContext: {} });

      assert.equal(await hasActiveAiConsent(db, userId!), true);
      await revokeConsent(db, userId!, "AI_PROCESSING");
      assert.equal(await hasActiveAiConsent(db, userId!), false);
      await assert.rejects(real.create(userId!, input()), { code: "AI_CONSENT_REQUIRED" });
      // El simulador no requiere consentimiento de IA.
      const allowed = await simulated.create(userId!, input());
      assert.equal(allowed.practice.provider, "SIMULATED");
      await db.practiceSession.deleteMany({ where: { userId: userId! } });
    });

    await suite.test("la revocación es idempotente y visible en el perfil", async () => {
      assert.equal(await revokeConsent(db, userId!, "AI_PROCESSING"), false);
      const profile = await auth.me(userId!);
      const ai = profile.consents.find((consent) => consent.type === "AI_PROCESSING")!;
      assert.ok(ai.revokedAt);
    });

    await suite.test("la ruta de revocación responde 204 y exige sesión", async () => {
      const session = await db.authSession.create({ data: { userId: userId!, refreshTokenHash: randomUUID(), expiresAt: new Date(Date.now() + 3_600_000) } });
      const token = signAccess(userId!, session.id, secret);
      const app = createApp(parseEnv({ NODE_ENV: "test" }), auth);
      await request(app).delete("/api/v1/users/me/consents/AI_PROCESSING").expect(401);
      await request(app).delete("/api/v1/users/me/consents/AI_PROCESSING").set("Authorization", `Bearer ${token}`).expect(204);
      await request(app).delete("/api/v1/users/me/consents/OTRO").set("Authorization", `Bearer ${token}`).expect(400);
    });
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
