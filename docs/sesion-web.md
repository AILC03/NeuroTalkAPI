# Sesión web: responsabilidades del servidor y del cliente

Documento técnico de la Beta. No sustituye al contrato REST (`api.md`) ni a las
decisiones de seguridad (`seguridad-privacidad.md`).

## Cómo funciona

1. `POST /auth/login` con `platform: "web"` devuelve el access token en el cuerpo y el
   refresh en una cookie.
2. El cliente guarda el access **solo en memoria** y lo envía como `Authorization`.
3. Al expirar el access (15 minutos), el cliente llama a `POST /auth/refresh` sin cuerpo
   de token: la cookie viaja automáticamente.
4. El servidor rota el refresh: invalida el valor anterior y entrega uno nuevo en la
   misma cookie.

## Cookie `neurotalk_refresh`

| Atributo | Valor |
| --- | --- |
| `HttpOnly` | Sí: JavaScript no puede leerla |
| `Secure` | Sí en producción (HTTPS) |
| `SameSite` | `None` en producción, `Lax` en desarrollo |
| `Path` | `/api/v1/auth` |
| Duración | 7 días |

## Lo que garantiza el servidor

- El refresh web **solo** se acepta por cookie; no se admite en el cuerpo.
- `login` y `refresh` web exigen `Origin` permitido y el marcador `X-CSRF-Token: 1`.
- La rotación es de un solo uso: reutilizar un refresh devuelve 401.
- Dos renovaciones simultáneas con el mismo refresh: solo una prospera.
- Logout y cambio de contraseña revocan la sesión de inmediato.

## Lo que debe hacer el cliente

- Guardar el access en memoria, nunca en `localStorage` ni en el bundle.
- Enviar `credentials: "include"` y `X-CSRF-Token: 1` en `login` y `refresh`.
- Reintentar una sola vez tras un 401 y **coordinar una única renovación** entre
  pestañas; renovar en paralelo provoca 401 en la segunda.
- Al recibir 401 tras el reintento, limpiar el estado y volver al acceso.
- Configurar `EXPO_PUBLIC_API_URL` con el dominio del backend o su variante terminada en
  `/api/v1`.

## Límite conocido: cookies entre dominios distintos

Con `neurotalk.vercel.app` y `neurotalkapi.onrender.com` la cookie es de **tercer
contexto**. Algunos navegadores bloquean cookies de terceros o las particionan, y la
renovación falla aunque el servidor esté correcto.

No se resuelve desde el backend. Opciones futuras, en orden de simplicidad:

1. Dominio propio con API en un subdominio (`api.neurotalk.com` y `neurotalk.com`), que
   siguen siendo el mismo sitio.
2. Proxy del mismo origen desde el cliente hacia la API.

Mientras no exista alguna de las dos, el síntoma esperado es: el acceso funciona, la
página recarga y el usuario vuelve al inicio de sesión.

## Comprobación manual

1. Iniciar sesión con una cuenta ficticia.
2. Confirmar en DevTools que `neurotalk_refresh` es `HttpOnly` y `Secure`.
3. Recargar la página: el perfil debe restaurarse sin volver a escribir la contraseña.
4. Esperar 16 minutos o invalidar el access y usar la aplicación: debe renovarse sin
   intervención.
5. Cerrar sesión: la cookie desaparece y el refresh deja de servir.

## Pruebas automatizadas

- Cookie con atributos por entorno, rotación y rechazo de reutilización: `tests/auth.test.ts`.
- Renovación concurrente con una sola ganadora: `tests/database.test.ts`.
- `TRUST_PROXY` desactivado por defecto: `tests/app.test.ts`.
