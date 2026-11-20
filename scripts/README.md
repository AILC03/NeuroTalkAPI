# Scripts de mantenimiento y pruebas

- `seed.ts` / `npm run db:seed`: catálogo idempotente sin cuentas de usuario. Cambiar una versión publicada produce error; no sobrescribe ni borra prácticas.
- `migrate-test.ts` / `npm run db:migrate:test`: migraciones existentes sobre TEST_DATABASE_URL validada; no permite recurrir silenciosamente a desarrollo.
- `start-e2e.ts` / `npm run test:web-server`: servidor temporal para la suite Playwright del frontend, con base **local** `_test`, JWT aleatorio y puertos/origen 3018/8088. No es un comando de producción ni cambia `.env`; tampoco migra o resetea datos. Se ejecuta desde las pruebas web y requiere cliente Prisma/migraciones previamente preparados.

No imprimir conexiones o secretos para diagnosticar. No utilizar pruebas sobre datos ajenos. Las E2E son exclusivamente web, con un worker de navegador; no ejecutan Android.
