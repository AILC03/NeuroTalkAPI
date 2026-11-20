import type { ErrorRequestHandler } from "express";

export class AppError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "Ocurrió un error inesperado.";

  if (error instanceof AppError) {
    ({ status, code, message } = error);
  } else if (error && typeof error === "object" && "type" in error) {
    if (error.type === "entity.parse.failed") {
      status = 400; code = "INVALID_JSON"; message = "El cuerpo JSON no es válido.";
    } else if (error.type === "entity.too.large") {
      status = 413; code = "PAYLOAD_TOO_LARGE"; message = "La solicitud supera el tamaño permitido.";
    } else if (error.type === "charset.unsupported" || error.type === "encoding.unsupported") {
      status = 415; code = "UNSUPPORTED_ENCODING"; message = "La codificación no está permitida.";
    }
  }
  // No registrar error.message, stack, cuerpos, cookies ni URL de solicitudes.
  if (status >= 500) console.error(JSON.stringify({ event: "request_failed", code, requestId: res.locals.requestId }));
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
};
