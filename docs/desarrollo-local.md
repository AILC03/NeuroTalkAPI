# Desarrollo local — primera implementación

**Estado actualizado para Avance 2:** entrega enfocada exclusivamente en web; móvil aplazado. El recorrido de biblioteca/prácticas/chat ya está conectado desde Expo web y cuenta con pruebas E2E de navegador. Las observaciones históricas sobre pantallas pendientes más abajo pertenecen a la implementación inicial; el estado vigente está en `registro-desarrollo.md` y el registro del frontend. No iniciar Android Studio/emuladores para esta etapa.

## Estado comprobado

- Dos repositorios Git locales independientes (`main`), sin remotos ni commits.
- API Express 5 / TypeScript: `/api/v1/health`, errores JSON con requestId, Helmet, CORS por lista, límite de cuerpo y rate limiting de autenticación.
- Registro, login, refresh rotado, logout, perfil propio y eliminación de cuenta implementados en servicios/rutas.
- Contraseñas bcrypt, access JWT de 15 minutos y sesiones refresh revocables, con vencimiento absoluto de siete días desde login.
- Prisma Client generado; migraciones inicial/integridad aplicadas en desarrollo y pruebas locales.
- 33 pruebas aprobadas, incluidas autenticación y prácticas con PostgreSQL real; ninguna omitida en la ejecución documentada.
- Cliente Expo para registro/login, recuperar sesión, editar nombre, logout y confirmar borrado. Tipos correctos y exportación web generada.
- Autenticación contra base real probada automáticamente. Catálogo, prácticas y chat simulado implementados en backend; faltan sus pantallas Expo. Android en dispositivo/emulador y prueba manual web siguen pendientes.

## 1. Crear bases locales de desarrollo y pruebas

El entorno actual usa PostgreSQL 18 y bases locales dedicadas `NeuroTalk` y `NeuroTalk_Test`, con conexión configurada y verificada. Para reproducir en otro equipo, usa pgAdmin con tus credenciales y crea bases **dedicadas**, por ejemplo `neurotalk_dev` y `neurotalk_test`. Asigna un usuario de aplicación con permisos/propiedad de esas bases; no reutilices una base que contenga otros proyectos.

No envíes la contraseña por chat. En `neurotalk-api`, copia `.env.example` a `.env` solo si no existe. Descomenta y completa `DATABASE_URL`, `JWT_ACCESS_SECRET` y, opcionalmente, `TEST_DATABASE_URL`. Codifica caracteres especiales del usuario/contraseña en la URL. El `.env` se excluye de Git, pero puede sincronizarse mediante OneDrive: revisa los permisos de tu cuenta/carpeta.

Para generar un secreto local, ejecutar en la terminal y pegar el resultado **únicamente en `.env`**:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Para no habilitar autenticación todavía, deja comentadas AMBAS variables de conexión/JWT. El servidor de desarrollo inicia con health y responde 503 a auth. Producción exige configuración completa.

## 2. Backend

```powershell
npm ci
npm run db:*generate*
npm run db:validate
npm run db:migrate
npm run db:seed
npm run typecheck
npm test
npm run dev
```

Estos comandos presuponen `.env` configurado. `db:migrate` usa `migrate deploy`: aplica SQL existente sin resetear la base ni generar cambios automáticamente. El generador/validador requieren DATABASE_URL en la configuración Prisma, pero no abren conexión. No introducir una URL ficticia para ejecutar migraciones.

Comprobar: `http://localhost:3000/api/v1/health`. Es **liveness**, no una garantía de conectividad PostgreSQL. En producción: `npm run build` y `npm start`. El cliente generado es necesario antes de compilar; queda fuera de Git y se recrea con `db:generate`.

## 3. Prueba de integración real

La prueba solo se ejecuta con `TEST_DATABASE_URL` cuyo nombre termine en `_test` (sin distinguir mayúsculas). Completa esa variable en `.env` y migra primero esa base con el comando protegido:

```powershell
npm run db:migrate:test
npm test
```

El comando toma TEST_DATABASE_URL desde `.env` y la usa solo en el subproceso de migración. Si falta, su base no termina en `_test` o coincide literalmente con desarrollo, aborta sin recurrir a DATABASE_URL. Las pruebas crean usuarios ficticios y limpian solo sus UUIDs/recursos; no truncan tablas ni resetean otras bases. La suite de prácticas carga también el catálogo de pruebas de forma idempotente.

## 4. Frontend

En `neurotalk-app`:

```powershell
npm ci
# Copiar .env.example a .env si hace falta y ajustar EXPO_PUBLIC_API_URL.
npm run web
```

Web local: API en `http://localhost:3000/api/v1`; Expo en `http://localhost:8081`. Para emulador Android, usar `http://10.0.2.2:3000/api/v1`. Para teléfono físico, IP LAN del equipo con Express, misma red y permiso de firewall restringido a la red privada; no exponer la base PostgreSQL. Usa una versión de Expo Go compatible con SDK 58 o un development build. No se ha realizado compilación nativa ni instalación en Android.

No mezclar `127.0.0.1` y `localhost` en web: cookies/orígenes son distintos. Si cambias origen/puerto, actualizar `CLIENT_ORIGINS`.

### Despliegue web

En el frontend publicado en Vercel, configurar:

```text
EXPO_PUBLIC_API_URL=https://TU-BACKEND.onrender.com/api/v1
```

Esta variable se incorpora al bundle durante `npm run build:web`, por lo que Vercel
debe reconstruir el proyecto después de cambiarla. No apunta a `localhost`,
`127.0.0.1` ni a PostgreSQL.

En Render o el proveedor del backend, configurar el origen exacto sin ruta ni barra
final:

```text
CLIENT_ORIGINS=https://TU-SITIO.vercel.app
```

Para previews de Vercel se pueden añadir sus dominios exactos separados por comas.
No usar `*`. Comprobar `https://TU-BACKEND.onrender.com/api/v1/health` y, desde
DevTools del navegador publicado, que las solicitudes tengan la URL remota.

Las cookies de sesión web usan `SameSite=None` en producción. Con frontend y backend
en dominios distintos pueden requerirse dominios propios o un proxy del mismo sitio;
Vercel/Render no se consideran validados de extremo a extremo hasta probar cookies,
renovación y cierre de sesión desde HTTPS real.

## Rutas implementadas

- GET `/api/v1/health`
- POST `/api/v1/auth/register`
- POST `/api/v1/auth/login` (`platform`: `web` o `android`)
- POST `/api/v1/auth/refresh` (mismo `platform`)
- POST `/api/v1/auth/logout`
- GET/PATCH/DELETE `/api/v1/users/me`
- GET `/api/v1/scenarios` y `/api/v1/scenarios/:id`
- POST/GET `/api/v1/practices`, GET/DELETE `/api/v1/practices/:id`
- GET/POST `/api/v1/practices/:id/messages`
- GET `/api/v1/practices/:id/replies/:operationId`, POST a `.../retry`
- POST `/api/v1/practices/:id/pause`, `.../resume`, `.../finish`
- GET `/api/v1/practices/:id/result`

Web login/refresh requieren Origin permitido y `X-CSRF-Token: 1`: es un **marcador de encabezado personalizado**, no un secreto ni token aleatorio. Se combina con verificación estricta de Origin/CORS para impedir solicitudes de formulario cross-site. Refresh web se transporta solo en cookie HttpOnly; Android en SecureStore y cuerpo de renovación. Access en memoria en ambas plataformas. GET/PATCH/DELETE de perfil y logout requieren Bearer válido y sesión de autenticación vigente.

Logout es repetible por efecto, pero reusar un access ya revocado devuelve 401. El cliente coordina una sola renovación simultánea. Los límites en memoria de express-rate-limit sirven para una instancia local; no son un limitador distribuido ni se configura trust proxy sin revisar la infraestructura.

## Seguridad y alcance pendiente

Backend: auditoría actual sin vulnerabilidades reportadas. Frontend: **22 alertas conocidas (15 altas, 7 moderadas)** en Expo/Metro y dependencias (`braces`, `node-forge`, `uuid`, entre otras). La auditoría propone degradaciones de versión mayor incompatibles con el SDK elegido; no se aplicaron ni se ocultaron alertas. Las versiones actuales de braces y node-forge consultadas siguen en los rangos afectados. Revisar correcciones upstream/compatibilidad antes de publicar; no presentar el frontend como auditado sin vulnerabilidades.

Migraciones, bloqueos/límites y cascadas de prácticas ya fueron probados con PostgreSQL real. No hay cola externa/worker periódico: recuperación de PENDING y normalización de expiraciones se realizan al acceder a los endpoints. Correo, feedback real, dashboard y pantallas del chat siguen pendientes. Las pantallas actuales no implementan aviso legal/consentimiento definitivo ni verifican documentalmente la edad. Ver `registro-desarrollo.md` y los README por carpeta de src.
