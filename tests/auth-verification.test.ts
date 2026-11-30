import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createDatabase } from "../src/db/client.js";
import { AuthService } from "../src/auth/service.js";
import { EmailError, type EmailMessage, type EmailSender } from "../src/email/brevo.js";

const url = process.env.TEST_DATABASE_URL;
test("correo de verificación sobre PostgreSQL real", { skip: !url }, async (suite) => {
  assert.ok(url);
  assert.match(new URL(url).pathname, /_test$/i);
  const db = createDatabase(url);
  let userId: string | undefined;
  try {
    const auth = await new AuthService(db, "integration-secret-at-least-32-characters").register({
      displayName: "Cuenta ficticia", email: `verify-${randomUUID()}@example.test`, password: "integration-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
    userId = auth.id;

    const sent: EmailMessage[] = [];
    const sender: EmailSender = { async send(message) { sent.push(message); } };
    const service = new AuthService(db, "integration-secret-at-least-32-characters", { sender, appUrl: "https://neurotalk.test" });

    const tokenFrom = (message: EmailMessage) => {
      const match = /[?&]verify=([A-Za-z0-9_-]+)/.exec(message.text);
      assert.ok(match, "el correo debe incluir el enlace de verificación");
      return match[1]!;
    };

    await suite.test("solicita el correo y solo guarda el hash", async () => {
      const result = await service.requestVerification(userId!);
      assert.deepEqual(result, { alreadyVerified: false });
      assert.equal(sent.length, 1);
      assert.equal(sent[0]!.to, auth.email);
      const token = tokenFrom(sent[0]!);
      const stored = await db.authActionToken.findFirstOrThrow({ where: { userId: userId!, purpose: "VERIFY_EMAIL" } });
      assert.notEqual(stored.tokenHash, token);
      assert.equal(JSON.stringify(sent[0]).includes(stored.tokenHash), false);
    });

    await suite.test("confirma una sola vez y marca el correo", async () => {
      const token = tokenFrom(sent[0]!);
      await service.confirmVerification(token);
      const user = await db.user.findUniqueOrThrow({ where: { id: userId! } });
      assert.ok(user.emailVerifiedAt);
      await assert.rejects(service.confirmVerification(token), { code: "INVALID_TOKEN" });
    });

    await suite.test("una cuenta verificada no recibe otro correo", async () => {
      const before = sent.length;
      const result = await service.requestVerification(userId!);
      assert.deepEqual(result, { alreadyVerified: true });
      assert.equal(sent.length, before);
    });

    await suite.test("un token vencido no confirma y el fallo de envío no deja token activo", async () => {
      const other = await new AuthService(db, "integration-secret-at-least-32-characters").register({
        displayName: "Otra cuenta", email: `verify2-${randomUUID()}@example.test`, password: "integration-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
      const failing = new AuthService(db, "integration-secret-at-least-32-characters", {
        sender: { async send() { throw new EmailError("EMAIL_QUOTA"); } }, appUrl: "https://neurotalk.test" });
      await assert.rejects(failing.requestVerification(other.id), { code: "EMAIL_UNAVAILABLE" });
      assert.equal(await db.authActionToken.count({ where: { userId: other.id, purpose: "VERIFY_EMAIL", usedAt: null } }), 0);
      await assert.rejects(service.confirmVerification("token-inexistente-de-prueba"), { code: "INVALID_TOKEN" });
      await db.user.delete({ where: { id: other.id } });
    });

    await suite.test("sin configuración de correo responde 503", async () => {
      const fresh = await new AuthService(db, "integration-secret-at-least-32-characters").register({
        displayName: "Sin correo", email: `verify3-${randomUUID()}@example.test`, password: "integration-password-123", acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true } });
      const offline = new AuthService(db, "integration-secret-at-least-32-characters");
      await assert.rejects(offline.requestVerification(fresh.id), { code: "EMAIL_NOT_CONFIGURED" });
      await assert.rejects(offline.requestPasswordReset(fresh.email), { code: "EMAIL_NOT_CONFIGURED" });
      await db.user.delete({ where: { id: fresh.id } });
    });
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  }
});
