# email — correo transaccional con Brevo

## Archivos

- `brevo.ts`: `EmailSender`, transporte inyectable y cliente REST de Brevo. Clasifica fallos como `EMAIL_AUTH`, `EMAIL_QUOTA`, `EMAIL_TIMEOUT` o `EMAIL_ERROR`.
- `templates.ts`: asunto, texto y HTML en español para verificación de correo y recuperación de contraseña. El nombre para mostrar se escapa en HTML.

## Reglas

- Solo correo transaccional: nada de campañas, listas de contactos ni marketing.
- La clave de Brevo vive únicamente en el entorno del servidor (`BREVO_API_KEY`).
- El remitente debe estar verificado en Brevo (`EMAIL_FROM_ADDRESS`).
- Los enlaces se construyen con `APP_WEB_URL`; el destino nunca viene del cliente.
- El contenido no incluye contraseñas ni conversaciones. Solo nombre para mostrar, enlace y caducidad.
- Nunca se registran tokens, enlaces completos ni direcciones en logs.
- Ningún fallo propaga la respuesta de Brevo: el servicio informa un motivo propio.

## Configuración

Sin `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` y `APP_WEB_URL` juntas, los endpoints de correo
responden 503 `EMAIL_NOT_CONFIGURED` y el resto de la API funciona con normalidad.

## Pruebas

`tests/email-brevo.test.ts` cubre 201, 401, 403, 429, 5xx y timeout con transporte falso.
`tests/email-templates.test.ts` verifica enlace, caducidad, ausencia de contraseñas y
escape de HTML. Ninguna prueba envía correos reales.
