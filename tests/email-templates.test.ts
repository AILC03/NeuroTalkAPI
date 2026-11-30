import assert from "node:assert/strict";
import { test } from "node:test";
import { passwordResetEmail, verificationEmail } from "../src/email/templates.js";

test("la verificación incluye enlace, caducidad e instrucción en español", () => {
  const link = "https://neurotalk.vercel.app/?verify=token-ficticio";
  const email = verificationEmail({ displayName: "Cuenta ficticia", link, expiresInHours: 24 });
  assert.match(email.subject, /verifica/i);
  assert.equal(email.text.includes(link), true);
  assert.equal(email.html.includes(link), true);
  assert.match(email.text, /24 horas/);
  assert.match(email.text, /solo puede usarse una vez/);
  assert.equal(/contraseña/i.test(email.text), false);
});

test("la recuperación explica el cambio y no incluye ninguna contraseña", () => {
  const link = "https://neurotalk.vercel.app/?reset=token-ficticio";
  const email = passwordResetEmail({ displayName: "Cuenta ficticia", link, expiresInMinutes: 30 });
  assert.match(email.subject, /restablece/i);
  assert.match(email.text, /30 minutos/);
  assert.match(email.text, /contraseña actual sigue siendo válida/);
  assert.equal(email.text.includes(link), true);
});

test("el nombre para mostrar se escapa en HTML", () => {
  const email = verificationEmail({ displayName: "<script>alert(1)</script>", link: "https://example.test/x", expiresInHours: 24 });
  assert.equal(email.html.includes("<script>"), false);
  assert.match(email.html, /&lt;script&gt;/);
});
