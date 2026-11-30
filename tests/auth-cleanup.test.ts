import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { purgeExpired } from "../src/auth/cleanup.js";
import { AuthService } from "../src/auth/service.js";
import { hashToken } from "../src/auth/security.js";
import { PURGE_RETENTION_MS } from "../src/config/limits.js";

const url = process.env.TEST_DATABASE_URL;
test("purga de credenciales sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  let userId: string | undefined;
  try {
    const user = await db.user.create({ data: { email: `purge-${randomUUID()}@example.test`, displayName: "Prueba", passwordHash: "not-a-real-hash" } });
    userId = user.id;
    const now = new Date("2026-11-29T18:00:00.000Z");
    const old = new Date(now.getTime() - PURGE_RETENTION_MS - 86_400_000);
    const recent = new Date(now.getTime() - 86_400_000);

    const session = (expiresAt: Date, revokedAt: Date | null = null) => db.authSession.create({ data: {
      userId: user.id, refreshTokenHash: randomUUID(), expiresAt, revokedAt } });
    const token = (expiresAt: Date, usedAt: Date | null = null) => db.authActionToken.create({ data: {
      userId: user.id, purpose: "RESET_PASSWORD", tokenHash: hashToken(randomUUID()), expiresAt, usedAt } });

    await suite.test("elimina solo lo vencido hace más de siete días", async () => {
      const oldSession = await session(old);
      const revokedOld = await session(new Date(now.getTime() + 86_400_000), old);
      const liveSession = await session(new Date(now.getTime() + 86_400_000));
      const oldToken = await token(old);
      const usedOld = await token(new Date(now.getTime() + 86_400_000), old);
      const liveToken = await token(new Date(now.getTime() + 86_400_000));

      // La purga es global y otras suites pueden invocarla en paralelo; se verifica por
      // identificadores y no por conteos.
      await purgeExpired(db, now);

      const ids = [oldSession.id, revokedOld.id, liveSession.id];
      const remainingSessions = await db.authSession.findMany({ where: { id: { in: ids } }, select: { id: true } });
      assert.deepEqual(remainingSessions.map((row) => row.id), [liveSession.id]);
      const remainingTokens = await db.authActionToken.findMany({ where: { id: { in: [oldToken.id, usedOld.id, liveToken.id] } }, select: { id: true } });
      assert.deepEqual(remainingTokens.map((row) => row.id), [liveToken.id]);
    });

    await suite.test("un fallo de purga no altera el login", async () => {
      const failing = new AuthService(db, "integration-secret-at-least-32-characters", undefined,
        async () => { throw new Error("purga no disponible"); });
      const email = user.email;
      await db.user.update({ where: { id: user.id }, data: { passwordHash: await import("bcrypt").then((m) => m.default.hash("purge-password-123", 4)) } });
      const result = await failing.login(email, "purge-password-123");
      assert.equal(result.user.id, user.id);
    });
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
