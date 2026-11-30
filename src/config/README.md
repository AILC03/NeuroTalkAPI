# config — configuración del servidor

`env.ts` valida variables mediante Zod y devuelve `AppConfig`; no lee ni escribe credenciales en logs. `server.ts` carga `.env` antes de usarlo.

`limits.ts` contiene constantes de tiempo compartidas entre configuración y dominio:

- `REPLY_LEASE_MS = 150_000`: arrendamiento de una operación de respuesta; `practices/state.ts` lo reexporta para no duplicar el valor. Cualquier timeout de proveedor debe quedar por debajo.
- `PROMPT_HISTORY_LIMIT = 20`: turnos recientes enviados al proveedor en cada solicitud.
- `MAX_REPLY_CHARS = 2_000`: máximo de una respuesta del modelo, en puntos Unicode.
- `VERIFICATION_TOKEN_TTL_MS` y `RESET_TOKEN_TTL_MS`: vigencia de los enlaces de correo (24 h y 30 min).
- `EMAIL_RATE_WINDOW_MS` y `EMAIL_RATE_LIMIT`: ventana y máximo de solicitudes de correo (5 por hora).

## Variables

- NODE_ENV: development/test/production; PORT: entero 1–65535.
- CLIENT_ORIGINS: lista separada por comas de orígenes HTTP(S) exactos, sin rutas ni barra final. No acepta `*`.
- CONVERSATION_PROVIDER: `SIMULATED` (predeterminado) o `GEMINI`. OpenAI no se usa en la Beta y se rechaza en arranque.
- BREVO_API_KEY, EMAIL_FROM_ADDRESS y APP_WEB_URL: se configuran juntas para habilitar correo; sin ellas los endpoints de correo responden 503 y el resto de la API funciona.
- EMAIL_FROM_NAME: nombre visible del remitente, predeterminado "NeuroTalk".
- TRUST_PROXY: `true` solo cuando el servicio corre detrás del proxy de Render. Desactivado por defecto; activarlo en local permitiría falsear `X-Forwarded-For` y saltarse los límites por IP.
- GEMINI_API_KEY, GEMINI_MODEL: obligatorias juntas solo cuando `CONVERSATION_PROVIDER=GEMINI`; nunca se registran ni se devuelven.
- GEMINI_TIMEOUT_MS: entero entre 5 000 y 120 000; predeterminado 120 000. Debe ser menor que `REPLY_LEASE_MS` (150 000) o el arranque falla.
- DATABASE_URL y JWT_ACCESS_SECRET: configurar juntas; protocolo PostgreSQL y secreto mínimo de 32 caracteres. Producción exige ambas.

Sin conexión configurada, desarrollo permite health pero auth responde 503; no se usan credenciales o sesiones ficticias. TEST_DATABASE_URL pertenece a los comandos/pruebas, no al servidor HTTP.

Pruebas: `tests/app.test.ts` cubre valores por defecto, errores, protocolo, configuración parcial, modo Gemini incompleto y coherencia entre timeout y arrendamiento. No abrir `.env` ni imprimir sus valores para depurar: mostrar solo presencia/estado de validación.
