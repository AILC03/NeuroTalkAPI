# Plan técnico — Spec 005: Correo, verificación y recuperación

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 4.

**Estado:** aprobado el 29 de noviembre de 2026. Brevo, contenido propio y remitente
verificado; verificación opcional para practicar.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `src/email/brevo.ts` (nuevo) | `EmailSender` y cliente REST de Brevo con transporte inyectable | RF-12, RF-15, RF-16 |
| `src/email/templates.ts` (nuevo) | Asunto y cuerpos en texto y HTML para verificación y recuperación | RF-13, RF-14 |
| `src/auth/actionTokens.ts` (nuevo) | Emisión, invalidación y consumo de tokens con hash | RF-2, RF-3, RF-19, RF-20 |
| `src/auth/service.ts` | Casos de uso de verificación y recuperación | RF-1, RF-4 a RF-11 |
| `src/auth/routes.ts` | Endpoints, límites y respuestas sin enumeración | RF-1, RF-5, RF-7, RF-10, RF-18, RF-21 |
| `src/config/env.ts` | `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `APP_WEB_URL` | RF-12, RF-13 |
| `src/config/limits.ts` | Caducidades y límites de solicitudes | RF-2, RF-8, RF-18 |
| `prisma/schema.prisma` | Índice por propósito y caducidad para invalidar tokens | RF-3, RF-20 |
| `docs/api.md`, READMEs | Contrato y operación | — |

## Configuración

| Variable | Obligatoria | Regla |
| --- | --- | --- |
| `BREVO_API_KEY` | Si el correo está habilitado | Cadena no vacía; nunca se registra |
| `EMAIL_FROM_ADDRESS` | Igual | Correo válido verificado en Brevo |
| `EMAIL_FROM_NAME` | No | 1–80 caracteres; predeterminado "NeuroTalk" |
| `APP_WEB_URL` | Igual | URL absoluta usada para construir el enlace |

Sin configuración de correo, los endpoints responden 503 `EMAIL_NOT_CONFIGURED`. El
resto de la API sigue funcionando: la verificación no bloquea prácticas ni sesiones.

## Modelo de datos

`AuthActionToken` ya existe. Solo se añade un índice para localizar tokens activos por
usuario y propósito:

```prisma
@@index([userId, purpose, usedAt])
```

No se guarda el token en claro en ninguna columna ni tabla.

## Contrato

| Método y ruta | Entrada | Resultado |
| --- | --- | --- |
| POST `/auth/verification/request` | Bearer | 202 sin cuerpo relevante; 204 si ya estaba verificado |
| POST `/auth/verification/confirm` | `{token}` | 204; 400 genérico si inválido |
| POST `/auth/password-reset/request` | `{email}` | 202 siempre |
| POST `/auth/password-reset/confirm` | `{token,newPassword}` | 204 y sesiones revocadas; 400 genérico |

- Los tokens no aparecen nunca en respuestas.
- `verification/confirm` no requiere sesión: el enlace se abre desde el correo.
- `password-reset/request` responde igual para cuentas existentes e inexistentes.

## Decisiones técnicas

| Decisión | Alternativa descartada | Motivo |
| --- | --- | --- |
| Token de 32 bytes con hash SHA-256 | Guardar el token en claro | Mismo criterio que los refresh tokens; una filtración no permite usarlos |
| Invalidar tokens previos al emitir uno nuevo | Permitir varios activos | Evita enlaces antiguos válidos y reduce superficie de abuso |
| Contenido de correo en `templates.ts` | Plantillas en Brevo | Sin dependencia externa ni paso manual en el panel |
| `EmailSender` inyectable | Llamar a `fetch` desde el servicio | Pruebas sin red ni cuota; un solo punto para clasificar errores |
| Recuperación con respuesta constante y sin enviar si no existe | 404 cuando el correo no existe | Evita enumeración de cuentas |
| Revocar todas las sesiones al cambiar contraseña | Revocar solo la actual | Un atacante con sesión previa queda fuera |
| Límite por usuario, IP y correo | Solo por IP | Evita abuso desde una cuenta y desde muchas IP |
| Verificación opcional | Bloquear prácticas sin verificar | No frena la demostración; el campo queda para una etapa posterior |

## Flujos

### Verificación

1. Usuario autenticado llama a `verification/request`.
2. Se marca `usedAt` en tokens `VERIFY_EMAIL` activos del usuario.
3. Se genera token, se guarda el hash con caducidad de 24 h.
4. Se envía el correo; si Brevo falla → 503, y el token se invalida.
5. El usuario abre el enlace y `verification/confirm` marca `emailVerifiedAt`.

### Recuperación

1. `password-reset/request` con cualquier correo.
2. Si la cuenta existe: invalidar tokens previos, crear token de 30 min, enviar correo.
3. Siempre 202, con el mismo cuerpo y sin diferencias medibles.
4. `password-reset/confirm` valida token, actualiza contraseña, consume el token y revoca
   todas las sesiones (`revokedAt`).

## Clasificación de errores de Brevo

| Situación | Tratamiento |
| --- | --- |
| 201 con `messageId` | Envío aceptado |
| 401/403 (clave o remitente) | `EMAIL_AUTH` → 503 en verificación |
| 429 (límite del plan) | `EMAIL_QUOTA` → 503 en verificación |
| 5xx o timeout | `EMAIL_ERROR` → 503 en verificación |

En recuperación, todos los fallos se registran internamente y la respuesta sigue siendo
202.

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Token: hash almacenado, caducidad, consumo único | RF-2, RF-19 |
| Emitir uno nuevo invalida el anterior | RF-3, RF-20 |
| Verificación: 202, confirmación, ya verificado, token vencido y reutilizado | RF-1 a RF-6 |
| Recuperación: 202 para cuenta existente e inexistente | RF-7, RF-8, RF-21 |
| Recuperación: cambia contraseña y revoca todas las sesiones | RF-9, RF-11 |
| Token inválido, vencido y usado devuelven el mismo 400 | RF-10 |
| Plantillas: enlace, caducidad y sin contraseña ni datos innecesarios | RF-13, RF-14 |
| Brevo: 201, 401, 429, 5xx y timeout con transporte falso | RF-15, RF-16 |
| Sin clave en respuestas ni logs | RF-17 |
| Límites por usuario, IP y correo | RF-18 |
| Sin configuración de correo → 503 y resto de la API intacta | RF-12 |

Ninguna prueba envía correos reales: el `EmailSender` se inyecta.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Enumeración de cuentas por tiempos distintos | Respuesta y trabajo constantes; no se consulta el envío en el camino de error |
| Enlaces filtrados en logs | Nunca registrar token, enlace ni cuerpo; solo códigos |
| Cuota de Brevo agotada | Motivo `EMAIL_QUOTA` y 503 explícito en verificación |
| Remitente no verificado en Brevo | Validación documentada y prueba real previa a la demo |
| Cambio de contraseña sin revocar sesiones | Prueba con dos sesiones activas |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | `routes.ts` | 202 sin token |
| RF-2 | `actionTokens.ts` | Hash y caducidad |
| RF-3 | Invalidación previa | Dos solicitudes |
| RF-4 | `confirmVerification` | `emailVerifiedAt` |
| RF-5 | Consumo único | Token usado y vencido |
| RF-6 | Cuenta ya verificada | 204 sin envío |
| RF-7 | `requestReset` | Mismo 202 |
| RF-8 | Token 30 min | Caducidad |
| RF-9 | `confirmReset` | Revocación total |
| RF-10 | Error genérico | Tres casos |
| RF-11 | `passwordSchema` | Contraseña inválida |
| RF-12 | `brevo.ts` | Cliente inyectado |
| RF-13 | `templates.ts` | Enlace y remitente |
| RF-14 | Contenido en español | Revisión de plantilla |
| RF-15 | Clasificación | 401/429/5xx |
| RF-16 | Recuperación silenciosa | Fallo sin cambio de respuesta |
| RF-17 | Sin logs sensibles | Revisión |
| RF-18 | Límites | Solicitudes repetidas |
| RF-19 | Solo hash | Inspección de tabla |
| RF-20 | Máximo activo | Varias solicitudes |
| RF-21 | Respuesta constante | Comparación de respuestas |
