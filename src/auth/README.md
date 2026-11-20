# auth — autenticación y perfil

## Archivos

- `security.ts`: validación de correo/contraseña, hash SHA-256 de refresh, generación aleatoria y firma/verificación JWT HS256 con issuer/audience.
- `service.ts`: registro bcrypt, login, rotación compare-and-swap, revocación, perfil y borrado de cuenta por propietario.
- `middleware.ts`: Bearer obligatorio y comprobación de AuthSession vigente; deposita identidad en `res.locals`.
- `routes.ts`: validaciones HTTP, cookies web, controles Origin/CSRF y rate limiting; conserva `parseBody` como wrapper compartido con pruebas existentes.

## Endpoints

POST `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; GET/PATCH/DELETE `/users/me` bajo `/api/v1`. Login/refresh reciben plataforma web/android. Modificar correo y login social no están implementados.

Web: refresh HttpOnly/Secure en producción y access en memoria; Android: refresh en SecureStore del cliente. Login/refresh web exigen origen permitido y marcador `X-CSRF-Token: 1`; no es un token secreto. El despliegue en dominios distintos aún requiere pruebas de cookies.

JWT: 15 minutos. Refresh: vencimiento absoluto de siete días desde login, aunque se rote su valor. Guardar solo hash del refresh. Bcrypt rechaza más de 72 bytes para no truncar. Borrar cuenta exige contraseña y elimina datos asociados mediante cascadas.

Pruebas: `tests/auth.test.ts` (HTTP con servicio inyectado y criptografía), `tests/database.test.ts` (PostgreSQL real: registro, hash, renovación concurrente, logout, cuenta). Verificación/reset por correo quedan para Beta; no presentarlos como terminados.
