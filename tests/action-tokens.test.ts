import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { consumeActionToken, issueActionToken } from "../src/auth/actionTokens.js";
import { hashToken } from "../src/auth/security.js";
import { RESET_TOKEN_TTL_MS } from "../src/config/limits.js";

const url = process.env.TEST_DATABASE_URL;
test("tokens de acción sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  let userId: string | undefined;
  try {
    const user = await db.user.create({ data: { email: `tokens-${randomUUID()}@example.test`, displayName: "Prueba", passwordHash: "not-a-real-hash" } });
    userId = user.id;
    const now = new Date("2026-11-29T18:00:00.000Z");

    await suite.test("solo se guarda el hash del token", async () => {
      const token = await issueActionToken(db, user.id, "VERIFY_EMAIL", 60_000, now);
      const row = await db.authActionToken.findFirstOrThrow({ where: { userId: user.id } });
      assert.notEqual(row.tokenHash, token);
      assert.equal(row.tokenHash, hashToken(token));
      assert.equal(JSON.stringify(row).includes(token), false);
      await db.authActionToken.deleteMany({ where: { userId: user.id } });
    });

    await suite.test("el consumo es de un solo uso y por propósito", async () => {
      const token = await issueActionToken(db, user.id, "RESET_PASSWORD", 60_000, now);
      assert.equal(await consumeActionToken(db, "VERIFY_EMAIL", token, now), null);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", token, now), user.id);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", token, now), null);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", "token-inventado-de-prueba", now), null);
      await db.authActionToken.deleteMany({ where: { userId: user.id } });
    });

    await suite.test("un token vencido no se consume", async () => {
      const token = await issueActionToken(db, user.id, "RESET_PASSWORD", 1_000, now);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", token, new Date(now.getTime() + 2_000)), null);
      await db.authActionToken.deleteMany({ where: { userId: user.id } });
    });

    await suite.test("emitir otro token invalida el anterior", async () => {
      const first = await issueActionToken(db, user.id, "RESET_PASSWORD", RESET_TOKEN_TTL_MS, now);
      const second = await issueActionToken(db, user.id, "RESET_PASSWORD", RESET_TOKEN_TTL_MS, now);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", first, now), null);
      assert.equal(await consumeActionToken(db, "RESET_PASSWORD", second, now), user.id);
      const active = await db.authActionToken.count({ where: { userId: user.id, purpose: "RESET_PASSWORD", usedAt: null } });
      assert.equal(active, 0);
    });
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
