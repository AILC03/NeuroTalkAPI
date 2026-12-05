<div align="center">

# NeuroTalk API

**Backend REST del simulador inteligente de comunicación NeuroTalk.**

<img src="https://img.shields.io/badge/Beta%20web-2F855A?style=flat-square" alt="Beta web">
<img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js">
<img src="https://img.shields.io/badge/Express-404040?style=flat-square&logo=express&logoColor=white" alt="Express">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma">
<img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">

[Aplicación web](https://neurotalk.vercel.app) · [Frontend](https://github.com/AILC03/NeuroTalk) · [Documentación](#documentación) · [Desarrollo local](#desarrollo-local)

</div>

---

## Acerca del proyecto

API REST para gestionar cuentas, escenarios conversacionales, prácticas y retroalimentación de NeuroTalk. Integra Gemini como proveedor de conversación y Brevo para correo transaccional.

> [!NOTE]
> Backend beta desplegado en Render con PostgreSQL en Supabase. La evidencia del 29/11/2026 y el registro posterior del cliente delimitan los recorridos verificados. La entrega sigue siendo académica, no un producto listo para distribución general.

## Funcionalidades

| Módulo | Responsabilidad |
| --- | --- |
| Autenticación | Registro, consentimientos y sesión |
| Escenarios | Catálogo y configuración de prácticas |
| Conversación | Respuestas con Gemini y manejo de respaldo |
| Feedback | Retroalimentación basada en evidencia |
| Actividad | Historial y estadísticas |
| Correo | Recuperación y verificación mediante Brevo |

## Arquitectura

```mermaid
flowchart LR
  A[Cliente Expo] -->|REST| B[Express / TypeScript]
  B --> C[Prisma]
  C --> D[(PostgreSQL)]
  B --> E[Gemini]
  B --> F[Brevo]
```

**Evidencias:** [Backend beta (29/11)](docs/evidencias/2026-11-29-beta-v1.md) · [Registro del cliente (30/11)](https://github.com/AILC03/NeuroTalk/blob/main/docs/registro-desarrollo.md).

## Documentación

- [Índice y decisiones pendientes](docs/README.md)
- [SRS: requisitos y aceptación](docs/SRS.md)
- [Reglas de negocio](docs/reglas-de-negocio.md)
- [Arquitectura y estados](docs/arquitectura.md)
- [Modelo y diccionario de datos](docs/modelo-de-datos.md)
- [Contrato REST](docs/api.md)
- [Escenarios y diseño conversacional](docs/escenarios.md)
- [Seguridad y privacidad](docs/seguridad-privacidad.md)
- [Pruebas y trazabilidad](docs/pruebas.md)
- [Plan de implementación](docs/plan.md)
- [Validaciones realizadas y alertas](docs/validacion-inicial.md)
- [Ejecución local y estado actual](docs/desarrollo-local.md)
- [Registro de desarrollo y evidencias](docs/registro-desarrollo.md)
- [Mapa de carpetas del código](src/README.md)
- [ADRs](docs/adr/README.md)

## Alcance y limitaciones

La beta incorpora IA real, feedback, historial, estadísticas y correo. La integración web posterior fue verificada con observaciones según el registro del cliente; quedan pruebas Android y escenarios parciales de aceptación. No se declara lista para uso general.

## Desarrollo local

Se fija Prisma 7.10.1 (CLI, cliente y adaptador PostgreSQL) para disponer de una versión reproducible, compatible con Node 22.14.0 del entorno inicial.

```powershell
npm ci
Copy-Item .env.example .env
# Completar DATABASE_URL y JWT_ACCESS_SECRET según docs/desarrollo-local.md.
npm run db:generate
npm run db:validate
npm run db:migrate
npm run db:seed
npm run typecheck
npm test
npm run dev
```

Se incluyen migración inicial, restricciones SQL y seed idempotente de escenarios; ya aplicados/verificados localmente. En otro entorno deben aplicarse de nuevo a su propia base. No ejecutar comandos contra una base compartida/producción sin revisar el destino. La validación del esquema no crea tablas. Sin conexión/autenticación, desarrollo permite liveness y devuelve 503 en auth, nunca un login ficticio.

**Dependencias:** actualizado Prisma de 7.10.0 a 7.10.1 y esquema válido. La evidencia del 29/11 registra 3 alertas altas transitivas de desarrollo. Consulta el estado actual con `npm audit` y revisa correcciones compatibles; no apliques degradaciones forzadas sin validación.

## Repositorios y despliegue

- [NeuroTalk](https://github.com/AILC03/NeuroTalk): cliente Expo, publicado en Vercel para la beta web.
- NeuroTalkAPI: backend en Render y PostgreSQL en Supabase para demostración.
- Desarrollo local con PostgreSQL. Revisa disponibilidad y cuotas de los proveedores antes de desplegar.

## Docker local

La configuración incluye PostgreSQL aislado y la API en contenedores. No reutiliza la base local `NeuroTalk`.

```powershell
Copy-Item .env.example .env
# Agregar al .env POSTGRES_PASSWORD y JWT_ACCESS_SECRET; no subirlos a Git.
docker compose config
docker compose up --build -d
curl.exe http://127.0.0.1:3000/api/v1/health
docker compose logs -f api
```

Al iniciar, el contenedor espera a PostgreSQL y ejecuta la API. Las migraciones y el seed se ejecutan explícitamente antes de iniciar o mediante el entorno local:

```powershell
docker compose down
```

El `POSTGRES_PASSWORD` debe ser seguro y, si contiene caracteres reservados de URL, puede requerir codificación. Para demostración local se recomienda una cadena alfanumérica generada. `JWT_ACCESS_SECRET` debe tener al menos 32 caracteres. Los secretos existen solo en `.env` o en el gestor de secretos del entorno.
