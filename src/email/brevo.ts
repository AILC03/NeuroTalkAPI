/** Motivos cerrados de fallo del correo; nunca se propaga la respuesta de Brevo. */
export type EmailFailure = "EMAIL_AUTH" | "EMAIL_QUOTA" | "EMAIL_TIMEOUT" | "EMAIL_ERROR";

export class EmailError extends Error {
  constructor(readonly reason: EmailFailure) {
    super(`Fallo de correo: ${reason}`);
    this.name = "EmailError";
  }
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/** Transporte inyectable para pruebas: ninguna prueba envía correos reales. */
export type EmailTransport = (input: string, init: RequestInit) => Promise<Response>;

export interface BrevoOptions {
  apiKey: string;
  fromAddress: string;
  fromName: string;
  timeoutMs?: number;
  transport?: EmailTransport;
}

const endpoint = "https://api.brevo.com/v3/smtp/email";

function isAbort(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

export class BrevoEmailSender implements EmailSender {
  private readonly transport: EmailTransport;
  private readonly timeoutMs: number;

  constructor(private readonly options: BrevoOptions) {
    this.transport = options.transport ?? ((input, init) => fetch(input, init));
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  async send(message: EmailMessage) {
    let response: Response;
    try {
      response = await this.transport(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", "api-key": this.options.apiKey },
        body: JSON.stringify({
          sender: { name: this.options.fromName, email: this.options.fromAddress },
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          htmlContent: message.html,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new EmailError(isAbort(error) ? "EMAIL_TIMEOUT" : "EMAIL_ERROR");
    }
    if (response.ok) return;
    if (response.status === 401 || response.status === 403) throw new EmailError("EMAIL_AUTH");
    if (response.status === 429) throw new EmailError("EMAIL_QUOTA");
    throw new EmailError("EMAIL_ERROR");
  }
}
