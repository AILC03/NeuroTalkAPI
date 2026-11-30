import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { AuthService } from "../src/auth/service.js";
import { hashToken } from "../src/auth/security.js";

const url = process.env.TEST_DATABASE_URL;
test("PostgreSQL real: registro, hash, rotación concurrente, logout y cascada de cuenta", { skip: !url }, async () => {
  assert.ok(url);
  // Defensa contra ejecutar la prueba accidentalmente sobre desarrollo/producción.
  const target = new URL(url);
  assert.match(target.pathname, /_test$/i);
  if (process.env.DATABASE_URL) {
    const dev = new URL(process.env.DATABASE_URL);
    assert.ok(target.hostname.toLowerCase() !== dev.hostname.toLowerCase()
      || (target.port || "5432") !== (dev.port || "5432") || target.pathname !== dev.pathname,
    "La base de pruebas debe ser independiente de desarrollo.");
  }
  const db = createDatabase(url);
  const auth = new AuthService(db, "integration-only-secret-at-least-32-characters");
  const email = `integration-${randomUUID()}@example.test`;
  let id: string | undefined;
  try {
    const user = await auth.register({ displayName: "Prueba ficticia", email, password: "integration-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
    id = user.id;
    const stored = await db.user.findUniqueOrThrow({ where: { id } });
    assert.notEqual(stored.passwordHash, "integration-password-123");
    assert.equal("passwordHash" in user, false);
    await assert.rejects(auth.register({ displayName: "Duplicado", email, password: "integration-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } }));
    await assert.rejects(auth.login(email, "wrong-password"));
    const login = await auth.login(email, "integration-password-123");
    const identity = await auth.authenticate(login.accessToken);
    const session = await db.authSession.findUniqueOrThrow({ where: { id: identity.sessionId } });
    assert.equal(session.refreshTokenHash, hashToken(login.refreshToken));
    const attempts = await Promise.allSettled([auth.refresh(login.refreshToken), auth.refresh(login.refreshToken)]);
    assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
    await auth.logout(identity.sessionId, id);
    await assert.rejects(auth.authenticate(login.accessToken));
    const secondLogin = await auth.login(email, "integration-password-123");
    await auth.deleteAccount(id, "integration-password-123");
    assert.equal(await db.authSession.count({ where: { userId: id } }), 0);
    await assert.rejects(auth.authenticate(secondLogin.accessToken));
  } finally {
    if (id) await db.user.deleteMany({ where: { id } });
    await db.$disconnect();
  }
});
