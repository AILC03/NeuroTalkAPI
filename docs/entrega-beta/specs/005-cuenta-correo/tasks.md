# Tareas — Spec 005: Correo, verificación y recuperación

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada.

**Estado:** aprobadas el 29 de noviembre de 2026.

---

- [x] **T1. Configuración y límites del correo.**
      Añadir `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` y `APP_WEB_URL`
      con validación condicional, más las caducidades y límites de solicitudes en
      `config/limits.ts`.
      (RF: RF-2, RF-8, RF-12, RF-13, RF-18)
      **Hecho cuando:** la configuración inválida falla nombrando la variable y sin
      imprimir valores; sin variables de correo la API sigue arrancando.

- [x] **T2. Envío con Brevo y errores normalizados.**
      Crear `src/email/brevo.ts` con `EmailSender`, transporte inyectable y motivos
      `EMAIL_AUTH`, `EMAIL_QUOTA`, `EMAIL_ERROR`; nunca propagar la respuesta del
      proveedor.
      (RF: RF-12, RF-15, RF-16)
      **Hecho cuando:** las pruebas con transporte falso cubren 201, 401, 429, 5xx y
      timeout, y ningún mensaje de error contiene la clave.

- [x] **T3. Plantillas propias.**
      Crear `src/email/templates.ts` con asunto, texto y HTML para verificación y
      recuperación, incluyendo enlace, caducidad e instrucción en español.
      (RF: RF-13, RF-14)
      **Hecho cuando:** las pruebas verifican el enlace, la caducidad legible y que no
      se incluye contraseña ni datos innecesarios.

- [x] **T4. Tokens de acción.**
      Crear `src/auth/actionTokens.ts`: emitir token de 32 bytes guardando solo el hash,
      invalidar los activos del mismo propósito, consumir una sola vez y rechazar
      vencidos; añadir índice `(userId, purpose, usedAt)` con su migración.
      (RF: RF-2, RF-3, RF-5, RF-19, RF-20)
      **Hecho cuando:** las pruebas confirman que no se guarda el valor en claro, que
      emitir otro invalida el anterior y que el consumo es único.

- [x] **T5. Verificación de correo.**
      Implementar `requestVerification` y `confirmVerification` en `AuthService`:
      respuesta 202 sin token, 204 si ya estaba verificada, 204 al confirmar y 400
      genérico ante token vencido, usado o inexistente.
      (RF: RF-1, RF-4, RF-5, RF-6)
      **Hecho cuando:** la prueba de integración marca `emailVerifiedAt` y un segundo
      intento con el mismo token falla sin distinguir el motivo.

- [x] **T6. Recuperación de contraseña.**
      Implementar `requestPasswordReset` y `confirmPasswordReset`: respuesta constante,
      envío solo si la cuenta existe, contraseña válida y revocación de todas las
      sesiones.
      (RF: RF-7 a RF-11, RF-16, RF-21)
      **Hecho cuando:** la prueba con dos sesiones activas confirma que ambas quedan
      revocadas y que un correo inexistente produce la misma respuesta sin envío.

- [x] **T7. Rutas y protección de abuso.**
      Exponer los cuatro endpoints con límites por usuario, IP y correo, y respuestas
      sin enumeración ni tokens.
      (RF: RF-1, RF-7, RF-17, RF-18, RF-21)
      **Hecho cuando:** las pruebas REST verifican 202, 204, 400, 503 sin configuración y
      429 al exceder el límite.

- [x] **T8. Composición y documentación.**
      Construir el `EmailSender` en `server.ts` solo si el correo está configurado;
      actualizar `docs/api.md`, `src/auth/README.md`, `src/email/README.md` y
      `docs/registro-desarrollo.md`.
      (RF: RF-12, RF-14)
      **Hecho cuando:** la documentación coincide con el contrato probado y describe el
      proceso de verificación de remitente en Brevo sin incluir claves.

- [x] **T9. Verificación y prueba real.**
      Ejecutar typecheck, pruebas, build y `prisma validate`; con autorización, enviar un
      correo real a una dirección propia y completar el flujo.
      (RF: RF-4, RF-9, RF-15)
      **Hecho cuando:** la suite queda en verde y existe evidencia del envío real sin
      registrar el enlace ni la clave.
      *Completada el 29 de noviembre de 2026:* un envío real con Brevo fue aceptado en
      618 ms usando la plantilla de verificación. La clave debía corregirse
      (`REVO_API_KEY` → `BREVO_API_KEY`) y Brevo bloqueaba la IP hasta autorizarla.
      El clic del enlace depende de la página del cliente, que se integrará con la guía
      del frontend; la confirmación del token ya está cubierta por pruebas.