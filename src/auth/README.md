# auth — autenticación y perfil

## Archivos

- `security.ts`: validación de correo/contraseña, hash SHA-256 de refresh, generación aleatoria y firma/verificación JWT HS256 con issuer/audience.
- `actionTokens.ts`: emisión, invalidación y consumo de tokens de verificación y recuperación; solo se persiste el hash.
- `service.ts`: registro bcrypt, login, rotación compare-and-swap, revocación, perfil, borrado de cuenta, verificación de correo y recuperación de contraseña.
- `middleware.ts`: Bearer obligatorio y comprobación de AuthSession vigente; deposita identidad en `res.locals`.
- `routes.ts`: validaciones HTTP, cookies web, controles Origin/CSRF, rate limiting y límites propios del correo.

## Endpoints

POST `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; GET/PATCH/DELETE `/users/me` bajo `/api/v1`. Login/refresh reciben plataforma web/android. Modificar correo y login social no están implementados.

Correo: `POST /auth/verification/request` (sesión requerida, 202 o 204 si ya estaba verificado), `POST /auth/verification/confirm` (sin sesión, 204), `POST /auth/password-reset/request` (202 siempre) y `POST /auth/password-reset/confirm` (204, revoca todas las sesiones). Los enlaces caducan a las 24 h y 30 min respectivamente y son de un solo uso.

Web: refresh HttpOnly/Secure en producción y access en memoria; Android: refresh en SecureStore del cliente. Login/refresh web exigen origen permitido y marcador `X-CSRF-Token: 1`; no es un token secreto. El despliegue en dominios distintos aún requiere pruebas de cookies.

JWT: 15 minutos. Refresh: vencimiento absoluto de siete días desde login, aunque se rote su valor. Guardar solo hash del refresh. Bcrypt rechaza más de 72 bytes para no truncar. Borrar cuenta exige contraseña y elimina datos asociados mediante cascadas.

Pruebas: `tests/auth.test.ts` (HTTP con servicio inyectado y criptografía), `tests/database.test.ts` (PostgreSQL real: registro, hash, renovación concurrente, logout, cuenta), `tests/auth-verification.test.ts` y `tests/auth-reset.test.ts` (tokens, verificación y recuperación) y `tests/auth-email-routes.test.ts` (rutas, respuestas uniformes y límites).
