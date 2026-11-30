import assert from "node:assert/strict";
import { test } from "node:test";
import { BrevoEmailSender, EmailError, type EmailTransport } from "../src/email/brevo.js";

const message = { to: "destino@example.test", subject: "Asunto", text: "Texto", html: "<p>Texto</p>" };

const senderWith = (transport: EmailTransport) =>
  new BrevoEmailSender({ apiKey: "clave-ficticia-de-brevo", fromAddress: "no-reply@example.test",
    fromName: "NeuroTalk", timeoutMs: 1_000, transport });

const rejection = (reason: string) => (error: unknown) => error instanceof EmailError && error.reason === reason;

test("envía remitente, destinatario y contenido al endpoint de Brevo", async () => {
  let url = ""; let init: RequestInit | undefined;
  const sender = senderWith(async (input, request) => { url = input; init = request; return new Response("{}", { status: 201 }); });
  await sender.send(message);
  assert.equal(url, "https://api.brevo.com/v3/smtp/email");
  const headers = init?.headers as Record<string, string>;
  assert.equal(headers["api-key"], "clave-ficticia-de-brevo");
  const body = JSON.parse(String(init?.body));
  assert.deepEqual(body.sender, { name: "NeuroTalk", email: "no-reply@example.test" });
  assert.deepEqual(body.to, [{ email: "destino@example.test" }]);
  assert.equal(body.subject, "Asunto");
  assert.equal(body.textContent, "Texto");
  assert.ok(init?.signal);
});

test("clasifica credenciales, cuota, servidor y timeout", async () => {
  await assert.rejects(senderWith(async () => new Response("{}", { status: 401 })).send(message), rejection("EMAIL_AUTH"));
  await assert.rejects(senderWith(async () => new Response("{}", { status: 403 })).send(message), rejection("EMAIL_AUTH"));
  await assert.rejects(senderWith(async () => new Response("{}", { status: 429 })).send(message), rejection("EMAIL_QUOTA"));
  await assert.rejects(senderWith(async () => new Response("boom", { status: 500 })).send(message), rejection("EMAIL_ERROR"));
  await assert.rejects(senderWith(async () => { throw Object.assign(new Error("abort"), { name: "TimeoutError" }); }).send(message), rejection("EMAIL_TIMEOUT"));
  await assert.rejects(senderWith(async () => { throw new Error("ECONNREFUSED"); }).send(message), rejection("EMAIL_ERROR"));
});

test("un fallo nunca expone la clave ni el cuerpo de Brevo", async () => {
  const sender = senderWith(async () => new Response(JSON.stringify({ message: "detalle interno de brevo" }), { status: 500 }));
  await assert.rejects(sender.send(message), (error: unknown) => {
    const text = String((error as Error).message);
    assert.equal(text.includes("clave-ficticia-de-brevo"), false);
    assert.equal(text.includes("detalle interno"), false);
    return true;
  });
});
