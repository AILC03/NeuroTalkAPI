# config — configuración del servidor

`env.ts` valida variables mediante Zod y devuelve `AppConfig`; no lee ni escribe credenciales en logs. `server.ts` carga `.env` antes de usarlo.

`limits.ts` contiene constantes de tiempo compartidas entre configuración y dominio. Hoy define `REPLY_LEASE_MS = 150_000`, el arrendamiento de una operación de respuesta; `practices/state.ts` lo reexporta para no duplicar el valor. Cualquier timeout de proveedor debe quedar por debajo de esa cifra.

## Variables

- NODE_ENV: development/test/production; PORT: entero 1–65535.
- CLIENT_ORIGINS: lista separada por comas de orígenes HTTP(S) exactos, sin rutas ni barra final. No acepta `*`.
- CONVERSATION_PROVIDER: solo SIMULATED en esta entrega. OPENAI se rechaza en arranque.
- DATABASE_URL y JWT_ACCESS_SECRET: configurar juntas; protocolo PostgreSQL y secreto mínimo de 32 caracteres. Producción exige ambas.

Sin conexión configurada, desarrollo permite health pero auth responde 503; no se usan credenciales o sesiones ficticias. TEST_DATABASE_URL pertenece a los comandos/pruebas, no al servidor HTTP.

Pruebas: `tests/app.test.ts` cubre valores por defecto, errores, protocolo, configuración parcial y bloqueo del proveedor real. No abrir `.env` ni imprimir sus valores para depurar: mostrar solo presencia/estado de validación.
