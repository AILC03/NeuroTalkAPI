# db — acceso PostgreSQL

`client.ts` crea Prisma Client con `@prisma/adapter-pg`. Recibe una cadena de conexión desde configuración, sin credenciales fijas, y no ejecuta migraciones o seeds al iniciar.

## Fuentes de verdad

- Modelo: `../../prisma/schema.prisma`.
- SQL versionado: `../../prisma/migrations/`.
- Cliente derivado: `../generated/prisma/` (ignorado por Git).

Comandos desde la raíz: `npm run db:generate`, `db:validate`, `db:migrate`, `db:migrate:test`, `db:seed`. Nunca aplicar SQL a una base equivocada. `db:migrate:test` exige TEST_DATABASE_URL y rechaza el mismo destino literal de desarrollo; verificar también que no sean alias del mismo servidor/base.

Transacciones y bloqueos se definen en los servicios que conocen las reglas. No mantener transacciones abiertas durante generación de respuestas. El cierre del servidor desconecta Prisma. Integración: `tests/database.test.ts` y `tests/practices.test.ts` sobre base independiente, con limpieza limitada a UUIDs creados por las pruebas.
