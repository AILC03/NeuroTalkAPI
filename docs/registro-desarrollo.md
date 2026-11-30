# Registro de desarrollo

## 2026-11-29 — Etapa 7: validación y entrega (`beta-v1`)

### Verificación previa

- `typecheck`, `build` y `prisma validate` correctos; **139 pruebas aprobadas** sin omisiones.
- `npm audit`: 3 alertas altas en herramientas de desarrollo de Prisma, justificadas en `seguridad-privacidad.md`.
- Sin secretos versionados: `.env` ignorado y ninguna clave en archivos rastreados.

### Migraciones y despliegue

- Siete migraciones aplicadas a Supabase con la conexión de sesión; enum `SIMULATED`/`GEMINI`, columnas nuevas y las dos prácticas existentes conservan `SIMULATED`.
- `dev` fusionada en `main` (`f7d36bd`) y desplegada en Render; `health` responde `mode: "GEMINI"`.

### Recorrido desplegado

Cuenta ficticia creada y eliminada en la misma ejecución: registro con consentimientos, login, refresh rotado, catálogo, práctica real con tres turnos `GEMINI` sin respaldo, cierre, feedback `READY` con 2 fortalezas y 1 aspecto, estadísticas por proveedor y borrado con 401 posterior. Duración total: 25.7 s.

Evidencia completa: `docs/evidencias/2026-11-29-beta-v1.md`.

### Limitaciones registradas

- Cookies entre Vercel y Render no validadas desde navegador real; el recorrido usó `platform: "android"`.
- Envío de correo desde Render no probado; el envío real se verificó en local.
- El cliente web no consume aún consentimientos, feedback ni estadísticas.
- Sin pruebas Android.

## 2026-11-29 — Etapa 6: seguridad, sesión y privacidad

### Implementación

- `TRUST_PROXY` desactivado por defecto; se activa solo detrás del proxy de Render y los límites usan la IP real en ese caso.
- Registro con aceptación explícita de aviso de privacidad, procesamiento con IA y mayoría de edad; tres filas en `UserConsent` con la versión `beta-1` y exposición en `GET /users/me`.
- `DELETE /users/me/consents/:type` revoca; sin consentimiento vigente de IA, las prácticas reales responden 403 `AI_CONSENT_REQUIRED` y el modo simulado sigue disponible.
- Purga oportunista de sesiones y tokens vencidos o revocados hace más de siete días, sin bloquear la respuesta.
- `overrides` de dependencias: `body-parser` 2.4.0 y `fast-uri` 3.1.9.
- Documento nuevo `docs/sesion-web.md` con responsabilidades del servidor y del cliente.

### Verificación ejecutada

- `npm run typecheck`, `npm run build` y `prisma validate` correctos.
- `npm test`: 139 pruebas aprobadas con PostgreSQL de pruebas en contenedor local.
- `npm audit`: de 5 alertas (4 altas, 1 moderada) a 3 altas, todas en herramientas de desarrollo de Prisma; justificación en `docs/seguridad-privacidad.md`.
- Cobertura nueva: consentimientos, revocación con bloqueo de prácticas reales, purga sin afectar sesiones vigentes y confianza de proxy.

### Pendiente

- Diagnóstico real de cookies entre Vercel y Render desde un navegador; requiere abrir la web publicada.
- Aplicación de las migraciones a Supabase al integrar en `main`.

## 2026-11-29 — Etapa 5: correo, verificación y recuperación

### Implementación

- `src/email/`: cliente de Brevo con transporte inyectable, errores normalizados (`EMAIL_AUTH`, `EMAIL_QUOTA`, `EMAIL_TIMEOUT`, `EMAIL_ERROR`) y plantillas propias en español.
- `src/auth/actionTokens.ts`: tokens de 32 bytes, solo hash en base, invalidación del anterior y consumo único con protección ante carreras.
- Verificación de correo con caducidad de 24 h y recuperación de contraseña con 30 min; cambiar la contraseña revoca todas las sesiones.
- Endpoints de correo con límite de 5 solicitudes por hora por usuario, IP y correo; respuesta uniforme para cuentas existentes e inexistentes.
- Sin `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` y `APP_WEB_URL`, solo los endpoints de correo responden 503.

### Verificación ejecutada

- `npm run typecheck`, `npm run build` y `prisma validate` correctos.
- `npm test`: 128 pruebas aprobadas con PostgreSQL de pruebas en contenedor local; ninguna envía correos reales.
- Cobertura nueva: tokens (hash, caducidad, invalidación, consumo único), verificación, recuperación con revocación de dos sesiones, plantillas, cliente Brevo con 401/429/5xx/timeout, rutas con 401/202/204/400/503/429.

### Prueba real

- 29 de noviembre de 2026: envío real con Brevo aceptado en 618 ms con la plantilla de
  verificación. Hubo que corregir el nombre de la variable (`REVO_API_KEY` →
  `BREVO_API_KEY`) y autorizar la IP en Brevo, que bloqueaba las solicitudes con 401.

### Pendiente

- Aplicación de las migraciones a Supabase al integrar en `main`.
- Página del cliente que consume `?verify=` y `?reset=` (guía del frontend).

## 2026-11-29 — Etapa 4: historial avanzado y estadísticas

### Implementación

- `GET /practices` acepta `provider`, `from` y `to` con intervalo `[from,to)` en la zona horaria del perfil y devuelve `hasFeedback` por elemento.
- `GET /api/v1/statistics` exige `provider` (`SIMULATED` o `GEMINI`) y devuelve período, zona horaria, definición de elegibilidad, totales, actividad diaria, distribución por categoría y dificultad, escenario frecuente y marca de empate.
- La duración se calcula con los intervalos de `PracticeActivity`, excluyendo pausas; la agregación se resuelve en SQL parametrizado, sin cargar prácticas en memoria.
- `src/statistics/time.ts` convierte fechas locales a instantes UTC con dos pasadas para tolerar cambios de horario y valida fechas inexistentes.
- Período predeterminado de 30 días, máximo de 366; sin datos se devuelven ceros y listas vacías.

### Verificación ejecutada

- `npm run typecheck` y `npm test`: 96 pruebas aprobadas con PostgreSQL de pruebas en contenedor local.
- Cobertura nueva: zona horaria y DST, validación de rangos, filtros combinados de historial, totales sin pausas, exclusión de prácticas sin participación o eliminadas, separación por proveedor, actividad por día local, distribuciones, empate de escenario y ruta REST con autorización.

### Pendiente

- Aplicación de las migraciones a Supabase al integrar en `main`.
- Integración del dashboard en el cliente (etapa posterior, fuera de este repositorio).

## 2026-11-29 — Etapa 3: retroalimentación estructurada

### Implementación

- `src/feedback/`: rúbrica `beta-1`, prompt con esquema JSON, validación con evidencia literal, adaptador de Gemini con salida estructurada, servicio de estados y rutas.
- El feedback se solicita manualmente sobre una práctica `COMPLETED` con proveedor real y al menos tres mensajes del usuario; con menos queda `INSUFFICIENT` sin llamar al proveedor.
- Cada fortaleza y cada aspecto por practicar cita una frase que debe existir en los mensajes del usuario; si no se verifica, la salida se rechaza como `INVALID_OUTPUT`.
- Bloqueo del proveedor y salida inválida no se sustituyen por texto simulado.
- Repetición, concurrencia y reintento no crean un segundo resultado visible; `Feedback.sessionId` es único.
- `strengths` y `practiceAreas` pasan a JSONB con evidencia y se añade `fallbackUsed`; la tabla estaba vacía.

### Verificación ejecutada

- `npm run typecheck`, `npm run build` y `prisma validate` correctos.
- `npm test`: 82 pruebas aprobadas con PostgreSQL de pruebas en contenedor local, sin llamadas reales al proveedor.
- Cobertura nueva: validación de salida y evidencia, adaptador con transporte falso, elegibilidad, `INSUFFICIENT`, `READY`, repetición sin nueva llamada, concurrencia, fallo/reintento, `BLOCKED`, `fallbackUsed`, cascada y REST con autorización.

### Pendiente

- Aplicación de las migraciones a Supabase al integrar en `main`.

### Prueba real

- 29 de noviembre de 2026: feedback `READY` en 1.3 s con `gemini-3.5-flash-lite`, dos
  fortalezas y un aspecto por practicar, con evidencia verificada contra los mensajes
  del usuario. Versiones `beta-1` y `feedback-1`. Consumo: 4 solicitudes.

## 2026-11-29 — Etapa 2: conversación real con Gemini

### Proveedor

- Se fijó `gemini-3.5-flash-lite` (15 RPM, 250 000 TPM, 500 RPD). `gemini-3.8-flash` se descartó para el nivel gratuito por su límite de 20 solicitudes diarias.
- `ConversationProvider` incorpora nombre y modelo; `ReplyOperation` guarda `provider`, `model` y `fallbackReason`, y `PracticeSession` guarda `fallbackMode`/`fallbackAt`.
- El arranque en modo real construye el adaptador con clave, modelo y timeout; el cliente no elige proveedor.

### Comportamiento

- Se envían los últimos 20 turnos; la respuesta se sanea y se limita a 2 000 puntos Unicode.
- Fallo técnico, cuota agotada, límite por minuto, timeout o respuesta inválida producen respuesta del simulador con `fallbackReason`.
- Tres respaldos consecutivos degradan la práctica (`fallbackMode`) sin volver a llamar al proveedor.
- Un bloqueo por políticas del proveedor deja la operación FAILED con `BLOCKED`; no se sustituye.
- La pausa conserva una respuesta válida en curso y no reactiva el tiempo.

### Verificación ejecutada

- `npm run typecheck`, `npm run build` y `prisma validate` correctos.
- `npm test`: 59 pruebas aprobadas con PostgreSQL de pruebas en contenedor local, sin llamadas reales a Gemini.
- Pruebas nuevas: prompt y ventana, adaptador con transporte falso, saneado, respaldo por cuota, bloqueo sin respaldo, degradación y reintento tras fallo aislado.
- **Prueba real el 29 de noviembre de 2026:** respuesta de `gemini-3.5-flash-lite` en ~1.5 s; recorrido local de una práctica y un envío, ambas operaciones `READY` con `provider: GEMINI` y sin respaldo. Consumo aproximado: 5 solicitudes del nivel gratuito.
- La prueba real detectó que un escenario iniciado por el personaje enviaba contenido vacío y caía al simulador con `EMPTY`; corregido con un turno inicial explícito y su prueba.

### Pendiente

- Aplicación de las migraciones a Supabase al integrar en `main`.
- Activar `CONVERSATION_PROVIDER=GEMINI` y `GEMINI_API_KEY` en Render cuando se decida publicar la Beta.

## 2026-11-19 — Docker, Supabase y despliegues web

### Base remota

- Se creó la base PostgreSQL remota de NeuroTalk en Supabase.
- Se aplicaron las migraciones existentes mediante la conexión directa de sesión y se cargaron los nueve escenarios mediante el seed idempotente.
- La aplicación usa el pooler transaccional de Supabase y las migraciones usan el pooler de sesión.
- La contraseña y las URLs completas no se registran en documentación, logs ni commits.

### Contenedores y Render

- Se añadió `Dockerfile`, `docker-compose.yml` y `.dockerignore`.
- Docker Compose local conserva migración y seed al iniciar el servicio completo.
- La imagen de Render ejecuta Node directamente con `node dist/server.js`; no ejecuta migraciones ni seed durante el arranque del servicio.
- Render debe recibir `DATABASE_URL`, `JWT_ACCESS_SECRET`, `CLIENT_ORIGINS`, `CONVERSATION_PROVIDER=SIMULATED` y `NODE_ENV=production`.
- El proceso debe escuchar en el puerto asignado por Render. El primer despliegue informó timeout de puerto y fue corregido al iniciar Node directamente; la respuesta definitiva de Render debe verificarse en su panel.

### Vercel

- Se añadió `vercel.json` con exportación estática Expo:
  - comando `npm run build:web`;
  - salida `dist`;
  - preset `Other`.
- El cliente normaliza `EXPO_PUBLIC_API_URL` y conserva `/api/v1` si solo se configuró el dominio del backend.
- No existen credenciales de base de datos, JWT ni OpenAI en variables del cliente.
- El despliegue web y el dominio final deben verificarse manualmente en Vercel; no afirmar que el recorrido o las cookies están validados hasta ejecutar un login real.

### Estado comprobado y pendiente

Comprobado:
- generación Prisma, esquema válido y migraciones aplicadas a Supabase;
- seed de nueve escenarios;
- API local con Supabase iniciada y health `ok`;
- exportación web Expo y typecheck del cliente.

Pendiente por confirmar en cada panel:
- servicio Render activo y health público;
- dominio Vercel definitivo;
- CORS con el dominio exacto;
- registro, login, refresh/cookie y recorrido web completos;
- despliegue móvil y pruebas nativas.

## 2026-10-18 — Prioridad web y pruebas E2E aisladas

Avance 2 pasa a concentrarse en web por decisión del responsable; móvil queda pendiente y no se inician emuladores (ADR-007). Se añadió `scripts/start-e2e.ts`, invocado por la suite web: exige TEST_DATABASE_URL local separada, utiliza 3018 y un secreto JWT efímero, carga catálogo idempotente y no ejecuta migraciones/reset ni modifica `.env`. El proceso se detiene al terminar la prueba. Las cuentas ficticias se limpian por API.

La revisión final mantuvo las 33 pruebas backend aprobadas y compilación correcta. Frontend registra aparte sus 14 tests y dos recorridos E2E web; no son pruebas nativas. No se cambiaron las reglas de negocio ni se habilitó IA real.

Este registro separa código implementado, comprobaciones ejecutadas y trabajo pendiente. Actualizarlo al completar cada módulo, junto con el README de la carpeta y el contrato REST. No registrar contraseñas, tokens o conversaciones reales.

## Integración posterior del frontend externo

El registro del repositorio hermano informa que el cliente Expo implementa el recorrido visual basado en Figma, biblioteca/configuración, chat, pausa/reanudación, resultado, historial y perfil. Los indicadores iniciales se calculan en cliente leyendo todas las páginas de prácticas finalizadas; no se añadió todavía un endpoint estadístico. Las pruebas manuales de navegador usan exclusivamente la base de pruebas. Esta información es externa a este repositorio y debe confirmarse en `neurotalk-app/docs/registro-desarrollo.md`; no constituye evidencia de pruebas backend ni de validación Android. Las limitaciones de frontend descritas en la entrada histórica siguiente corresponden al momento de terminar los módulos backend.

## 2026-10-16 — PostgreSQL local y módulos de práctica

### Base de datos

- Conexión local verificada sin imprimir credenciales.
- Migraciones `202610150001_initial` y `202610160001_integrity` aplicadas correctamente a desarrollo (`NeuroTalk`) y pruebas (`NeuroTalk_Test`). Ambas estaban vacías antes de aplicar SQL.
- Validación del sufijo de pruebas acepta `_test` sin distinguir mayúsculas; comando y pruebas rechazan un destino literal igual al de desarrollo.
- Catálogo de nueve escenarios cargado por seed idempotente. No se crean cuentas reales mediante seed.

### Módulos implementados

1. **Autenticación y perfil:** registro, login, access JWT, refresh rotado, logout, edición del nombre/zona y borrado de cuenta.
2. **Escenarios:** consulta autenticada del catálogo, categorías, búsqueda, detalle público, contexto opcional, iniciador y versiones.
3. **Prácticas:** creación idempotente, máximo cinco pendientes, snapshot, lista/detalle, pausa/reanudación/cierre, intervalos y borrado.
4. **Conversación:** guiones deterministas por escenario/dificultad, almacenamiento USER/ASSISTANT, aviso desde 25, cierre al 30, operaciones persistidas y reintentos.
5. **Resultado básico:** métricas reales y aviso de feedback futuro, sin análisis inventado.

### Documentación

- README en cada carpeta de código propio de `src`: raíz, config, http, db, auth, scenarios, conversation, practices y generated.
- `generated/README.md` explica el árbol Prisma excluido de Git; no se editan sus subcarpetas automáticas.
- Frontend: README en `src` y `src/lib` para dejar claras sus responsabilidades actuales, sin afirmar que ya tenga pantalla de chat.
- API, guía local y modelo actualizados. Mantener este hábito para cada nueva carpeta/módulo.

### Evidencias automatizadas

`npm test`: **33 pruebas aprobadas, ninguna fallida u omitida** en la ejecución de los módulos, incluyendo PostgreSQL real. Se ejecutaron:

- Hash de contraseña, renovación concurrente, revocación y eliminación de cuenta.
- Catálogo repetible, búsqueda/categoría y no exposición de instrucciones internas.
- Creación concurrente: solo una solicitud gana el último cupo disponible.
- Mensajes idempotentes y conflicto si se reutiliza clave con otro contenido.
- Treinta turnos reales persistidos, aviso al 25 y rechazo del 31; paginación por secuencia.
- Pausa manual, reanudación y corte de inactividad a 15 minutos con reloj controlado.
- Acceso de otro usuario rechazado para lecturas, mutaciones y operaciones.
- Bloqueo de segundo envío durante generación, respuesta que termina tras pausa, fallo/reintento, cierre pendiente y vencimiento de intento.
- Respuesta tardía descartada tras reintento o borrado; cascadas de mensajes/operaciones/intervalos verificadas.
- Publicación de otra versión sin cambiar una práctica existente.
- Recorrido HTTP autenticado contra PostgreSQL: escenario, crear, enviar, finalizar, eliminar y comprobar 404.

Las pruebas crean datos ficticios solo en TEST_DATABASE_URL y limpian los usuarios/recursos temporales que les pertenecen. El catálogo de pruebas permanece disponible. No equivalen a prueba manual de navegador/Android ni a evaluación de IA real.

### Límites pendientes

- Conectar biblioteca, configuración, prácticas y chat desde Expo; hoy el cliente solo ofrece autenticación/perfil.
- Historial avanzado con rangos temporales/proveedor y dashboard estadístico.
- Correos de verificación/recuperación, aviso/consentimientos finales y proveedor IA al final con presupuesto aprobado.
- No hay cola externa ni tarea periódica: las operaciones reservadas se recuperan al consultar su endpoint, y expiraciones se normalizan al acceder.
- Un futuro proveedor externo necesita timeout real menor al arrendamiento; el proveedor actual es simulado y no consume API.
- Despliegue, cookies entre dominios y validación Android siguen pendientes.
- Las alertas del árbol Expo/Metro siguen pendientes antes de publicar. La auditoría backend del 19 de noviembre de 2026 también reportó 5 vulnerabilidades transitivas (4 altas y 1 moderada); no se aplicó `audit fix --force` porque propone degradar Prisma a 6.12.0.
