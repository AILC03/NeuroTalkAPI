# Plan técnico — Spec 006: Seguridad, sesión y privacidad

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`).

**Estado:** aprobado el 29 de noviembre de 2026.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `src/config/env.ts` | `TRUST_PROXY` (booleano, por defecto `false`) | RF-6, RF-7 |
| `src/config/limits.ts` | Versión de política de privacidad y retención de purga | RF-9, RF-12 |
| `src/app.ts` | `trust proxy` según configuración | RF-6, RF-7 |
| `src/auth/cleanup.ts` (nuevo) | Purga de sesiones y tokens vencidos | RF-9, RF-10, RF-11 |
| `src/auth/consents.ts` (nuevo) | Registro, consulta y revocación de consentimientos | RF-12, RF-13, RF-14 |
| `src/auth/service.ts` | Registro con consentimientos, perfil ampliado y purga oportunista | RF-12, RF-13 |
| `src/auth/routes.ts` | Registro con aceptación explícita y revocación | RF-12, RF-14 |
| `src/practices/service.ts` | Bloqueo de prácticas reales sin consentimiento de IA | RF-15 |
| `package.json` | `overrides` de `body-parser` y `fast-uri` | RF-16 |
| `docs/sesion-web.md` (nuevo) | Responsabilidad del servidor frente al cliente | RF-2, RF-5 |
| `docs/seguridad-privacidad.md` | Riesgos aceptados y justificación | RF-17, RF-18 |

## Configuración nueva

| Variable | Predeterminado | Regla |
| --- | --- | --- |
| `TRUST_PROXY` | `false` | `true` solo si el servicio corre detrás del proxy de Render |

Sin ella, Express no confía en `X-Forwarded-For` y los límites usan la IP de la
conexión. Activarla en local permitiría falsear la IP.

## Contrato de consentimientos

```prisma
// Ya existe en el esquema:
model UserConsent {
  type          ConsentType   // PRIVACY_NOTICE | AI_PROCESSING | ADULT_DECLARATION
  policyVersion String
  acceptedAt    DateTime
  revokedAt     DateTime?
}
```

- Registro: `POST /auth/register` exige
  `acceptances: { privacyNotice: true, aiProcessing: true, adultDeclaration: true }`.
  Si falta alguna o es `false` → 400 `CONSENT_REQUIRED`.
- Se crea una fila por consentimiento con `policyVersion` vigente (`beta-1`).
- Perfil: `GET /users/me` añade `consents: [{type, policyVersion, acceptedAt, revokedAt}]`.
- Revocación: `DELETE /users/me/consents/AI_PROCESSING` → 204, marca `revokedAt`.
- Prácticas: `POST /practices` con proveedor real y sin consentimiento vigente → 403
  `AI_CONSENT_REQUIRED`. El modo simulado no lo requiere.

## Purga oportunista

`purgeExpired(db, now)`:

```sql
DELETE FROM "AuthSession" WHERE "expiresAt" < now - 7 days OR "revokedAt" < now - 7 days;
DELETE FROM "AuthActionToken" WHERE "expiresAt" < now - 7 days OR "usedAt" < now - 7 days;
```

- Se invoca sin `await` en registro, login y refresh; un fallo se ignora y no altera la
  respuesta (RF-11).
- No se ejecuta en cada request: solo en operaciones de autenticación, para no añadir
  latencia a las prácticas.

## Dependencias

| Paquete | Actual | Destino | Motivo |
| --- | --- | --- | --- |
| `body-parser` | 2.3.0 | 2.4.0 vía `overrides` | DoS con bytes sobrantes tras cuerpo comprimido; nos afecta por `express.json()` |
| `fast-uri` | 3.1.8 | 3.1.9 vía `overrides` | Suplantación de esquema y confusión de host |
| `prisma`, `@prisma/config`, `effect` | 7.10.1 | sin cambio | ReDoS en `effect`; solo herramientas de desarrollo, no runtime desplegado |

Justificación de las alertas aceptadas: el runtime del contenedor ejecuta
`node dist/server.js` con `npm ci --ignore-scripts`; `prisma` es `devDependency` y no se
incluye en la imagen de producción salvo el cliente generado. Se documentará la
comprobación en `docs/seguridad-privacidad.md`.

## Sesión web

`docs/sesion-web.md` describirá:

- Cookie `neurotalk_refresh`: `HttpOnly`, `Secure`, `SameSite=None` en producción, ruta
  `/api/v1/auth`.
- El access token vive en memoria del cliente; no se guarda en `localStorage`.
- Renovación: `POST /auth/refresh` con `platform: "web"`, origen permitido y
  `X-CSRF-Token: 1`; el refresh viaja solo por cookie.
- Rotación en cada renovación; un refresh reutilizado devuelve 401.
- Lo que depende del cliente: reintentar tras 401, coordinar una sola renovación, y
  alinear `EXPO_PUBLIC_API_URL` con el dominio del backend.
- Lo que depende del servidor: atributos de cookie, validación de origen y rotación.
- Límite conocido: navegadores que bloquean cookies de terceros pueden impedir la
  renovación entre dominios distintos; se documenta como riesgo hasta tener dominio
  propio o proxy del mismo sitio.

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Registro sin aceptación o con alguno en `false` → 400 | RF-12 |
| Registro con aceptación crea tres filas con versión vigente | RF-12, RF-13 |
| Perfil devuelve consentimientos sin identificadores internos | RF-13 |
| Revocar IA y crear práctica real → 403; simulado sigue permitido | RF-14, RF-15 |
| Purga elimina sesiones y tokens antiguos y conserva los recientes | RF-9, RF-10 |
| Un fallo de purga no altera la respuesta de login | RF-11 |
| `TRUST_PROXY` por defecto desactivado y activable por variable | RF-6, RF-7 |
| Rotación de refresh y rechazo de reutilización | RF-3, RF-4 |
| Cookies con atributos correctos en producción y desarrollo | RF-2 |
| Auditoría: `body-parser` y `fast-uri` corregidos; resto documentado | RF-16, RF-17 |
| Respuestas de error sin SQL, proveedor ni claves | RF-18, RF-19 |

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Cookies de terceros bloqueadas | Documentado; dominio propio o proxy en una etapa posterior |
| Confianza de proxy mal configurada | Desactivada por defecto y validada por pruebas |
| Purga que borra sesiones útiles | Solo vencidas o revocadas hace más de 7 días |
| Overrides que rompen dependencias | Pruebas completas y build tras el cambio |
| Alertas de Prisma mal evaluadas | Verificación de que el runtime no incluye el CLI |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | `routes.ts` | Refresh web con cookie y origen |
| RF-2 | `cookieOptions` | Atributos por entorno |
| RF-3 | Rotación existente | Refresh reutilizado |
| RF-4 | Compare-and-swap | Renovación concurrente |
| RF-5 | `docs/sesion-web.md` | Revisión del documento |
| RF-6 | `trust proxy` | IP real con proxy |
| RF-7 | `TRUST_PROXY` | Predeterminado desactivado |
| RF-8 | Limitadores separados | Contadores independientes |
| RF-9 | `cleanup.ts` | Registros antiguos eliminados |
| RF-10 | Llamada oportunista | Login y refresh |
| RF-11 | `.catch` silencioso | Fallo simulado de purga |
| RF-12 | Registro | Aceptación explícita |
| RF-13 | Perfil | Consentimientos listados |
| RF-14 | Revocación | `DELETE` de consentimiento |
| RF-15 | Prácticas | 403 sin consentimiento |
| RF-16 | `overrides` | `npm audit` |
| RF-17 | Documento | Justificación escrita |
| RF-18 | Revisión de logs | Sin datos sensibles |
| RF-19 | `errors.ts` | Respuestas genéricas |
