# NeuroTalk API

Backend de NeuroTalk: Node.js, Express, TypeScript, PostgreSQL y Prisma.

**Estado:** backend local con autenticación/perfil, catálogo de nueve escenarios, prácticas, mensajes y respuestas simuladas persistidas. Migraciones aplicadas a desarrollo y pruebas; 33 pruebas backend aprobadas, incluidas integración/concurrencia con PostgreSQL real. Este repositorio no contiene el cliente Expo: su integración y sus pruebas deben verificarse en `neurotalk-app`. Correo, IA/feedback real y endpoint estadístico escalable siguen pendientes; Avance 2 prioriza web y no incluye validación nativa Android.

Supabase contiene el esquema y el catálogo migrados. Docker Compose permite ejecutarlo localmente con PostgreSQL aislado. El despliegue web usa el Dockerfile en Render y el export estático del cliente en Vercel; URLs finales, dominio CORS y autenticación entre dominios deben verificarse después del despliegue.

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

## Alcance inmediato

El Avance 2 tendrá registro/login, biblioteca, configuración, chat **simulado**, persistencia, pausa y reanudación. La IA real, retroalimentación, historial completo, estadísticas y correos se implementarán después. No se requiere clave de OpenAI para desarrollar el prototipo.

## Herramientas del modelo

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

**Dependencias:** actualizado Prisma de 7.10.0 a 7.10.1 y esquema válido. La auditoría ejecutada el 19 de noviembre de 2026 reporta 5 vulnerabilidades en dependencias transitivas (4 altas y 1 moderada); `npm audit fix --force` propone degradar Prisma a 6.12.0, por lo que no se aplicó. Revisar una corrección compatible antes de desplegar.

## Repositorios y despliegue previstos

- `neurotalk-api`: backend en Render; PostgreSQL en Supabase para demostración.
- `neurotalk-app`: cliente Expo externo para Android y web; su estado no se valida desde este repositorio. El despliegue web en Vercel sigue previsto.
- Desarrollo con PostgreSQL local. Revisar disponibilidad, cuotas y condiciones de los planes gratuitos antes de desplegar. La API de OpenAI tiene facturación independiente de ChatGPT Plus.

Los repositorios frontend y backend existen por separado. Este backend tiene el remoto `origin` configurado y no se ha desplegado ningún servicio.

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
