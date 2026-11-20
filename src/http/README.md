# http — contratos transversales

- `errors.ts`: `AppError` comunica código/estado/mensaje público. `errorHandler` transforma JSON inválido, cuerpos grandes y errores inesperados en `{error:{code,message,requestId}}`.
- `validation.ts`: `parseInput`, UUID, dificultad y límite de paginación compartidos.

Cada solicitud recibe un UUID generado por el servidor. No confiar en IDs de trazabilidad enviados por el cliente. No devolver stack, SQL, mensajes internos del proveedor ni cuerpos de solicitudes. Logs de fallos solo incluyen evento/código/requestId.

Política: 400 entrada inválida, 401 autenticación, 403 origen/CSRF, 404 recurso inexistente o ajeno, 409 conflicto de dominio, 413 tamaño, 429 frecuencia y 500 error inesperado. Un 500 no significa que se pueda reintentar a ciegas un envío: conservar su clave de idempotencia.

Pruebas: `tests/app.test.ts`, `tests/auth.test.ts` y pruebas REST de `tests/practices.test.ts`. El catálogo interno y snapshots no se serializan directamente al cliente.
