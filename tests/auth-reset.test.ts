import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { AuthService } from "../src/auth/service.js";
import { EmailError, type EmailMessage, type EmailSender } from "../src/email/brevo.js";

const url = process.env.TEST_DATABASE_URL;
const secret = "integration-secret-at-least-32-characters";

test("recuperación de contraseña sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  let userId: string | undefined;
  try {
    const base = new AuthService(db, secret);
    const email = `reset-${randomUUID()}@example.test`;
    const user = await base.register({ displayName: "Cuenta ficticia", email, password: "original-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
    userId = user.id;
    const firstSession = await base.login(email, "original-password-123");
    const secondSession = await base.login(email, "original-password-123");

    const sent: EmailMessage[] = [];
    const sender: EmailSender = { async send(message) { sent.push(message); } };
    const service = new AuthService(db, secret, { sender, appUrl: "https://neurotalk.test" });
    let latestReset = "";
    const tokenFrom = (message: EmailMessage) => {
      const match = /[?&]reset=([A-Za-z0-9_-]+)/.exec(message.text);
      assert.ok(match, "el correo debe incluir el enlace de recuperación");
      return match[1]!;
    };

    await suite.test("un correo inexistente no envía nada ni crea tokens", async () => {
      await service.requestPasswordReset(`nadie-${randomUUID()}@example.test`);
      assert.equal(sent.length, 0);
      assert.equal(await db.authActionToken.count({ where: { purpose: "RESET_PASSWORD" } }), 0);
    });

    await suite.test("la recuperación envía un enlace válido y caducable", async () => {
      await service.requestPasswordReset(email);
      assert.equal(sent.length, 1);
      const token = tokenFrom(sent[0]!);
      const stored = await db.authActionToken.findFirstOrThrow({ where: { userId: userId!, purpose: "RESET_PASSWORD" } });
      assert.notEqual(stored.tokenHash, token);
      assert.ok(stored.expiresAt.getTime() - Date.now() <= 30 * 60 * 1000);
      // Un segundo enlace invalida el primero.
      await service.requestPasswordReset(email);
      assert.equal(sent.length, 2);
      const latest = tokenFrom(sent[1]!);
      await assert.rejects(service.confirmPasswordReset(token, "nueva-password-123"), { code: "INVALID_TOKEN" });
      latestReset = latest;
    });

    await suite.test("una contraseña inválida no consume el token", async () => {
      await assert.rejects(service.confirmPasswordReset(latestReset, "corta"), { code: "INVALID_PASSWORD" });
      assert.equal(await db.authActionToken.count({ where: { userId: userId!, purpose: "RESET_PASSWORD", usedAt: null } }), 1);
    });

    await suite.test("cambia la contraseña y revoca todas las sesiones", async () => {
      await service.confirmPasswordReset(latestReset, "nueva-password-123");
      await assert.rejects(service.confirmPasswordReset(latestReset, "otra-password-123"), { code: "INVALID_TOKEN" });
      // Las dos sesiones previas quedan revocadas antes de iniciar una nueva.
      const sessions = await db.authSession.findMany({ where: { userId: userId! } });
      assert.equal(sessions.length, 2);
      assert.equal(sessions.every((session) => session.revokedAt !== null), true);
      await assert.rejects(base.login(email, "original-password-123"), { code: "INVALID_CREDENTIALS" });
      await assert.rejects(base.authenticate(firstSession.accessToken), { code: "UNAUTHENTICATED" });
      await assert.rejects(base.authenticate(secondSession.accessToken), { code: "UNAUTHENTICATED" });
      await base.login(email, "nueva-password-123");
    });

    await suite.test("un fallo de envío no rompe la respuesta ni deja token activo", async () => {
      const other = await base.register({ displayName: "Otra cuenta", email: `reset2-${randomUUID()}@example.test`, password: "original-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
      const failing = new AuthService(db, secret, {
        sender: { async send() { throw new EmailError("EMAIL_QUOTA"); } }, appUrl: "https://neurotalk.test" });
      await failing.requestPasswordReset(other.email);
      assert.equal(await db.authActionToken.count({ where: { userId: other.id, purpose: "RESET_PASSWORD", usedAt: null } }), 0);
      await db.user.delete({ where: { id: other.id } });
    });
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
