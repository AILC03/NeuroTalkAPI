# practices — sesiones y chat persistido

## Archivos

- `state.ts`: bloqueos de fila, pausa por inactividad, intervalos y finalización de CLOSING; constantes de 15 minutos y reexportación del arrendamiento de respuesta (150 segundos) definido en `config/limits.ts`.
- `service.ts`: creación idempotente, lista/detalle, mensajes, ejecución/reintento de respuestas, pausa/reanudación/cierre, borrado, resultado básico y política de respaldo del proveedor.
- `routes.ts`: validación, autorización, respuestas HTTP y límite técnico de 60 envíos/reintentos por minuto por IP (una instancia).

## Reglas implementadas

- Cinco pendientes por usuario (ACTIVE/PAUSED/CLOSING), con bloqueo de User para creaciones concurrentes.
- UUID de creación por usuario y UUID de envío por práctica. Repetir con otro contenido/configuración devuelve 409.
- Snapshot inmutable de versión/contexto y proveedor fijado al crear (SIMULATED hoy; GEMINI preparado con `providerModel`).
- Hasta 30 mensajes USER, 2,000 puntos Unicode; aviso persistente desde 25. Mensajes inmodificables.
- Una operación pendiente por práctica. Secuencias calculadas bajo bloqueo; generación fuera de la transacción.
- Pausa explícita/salida notificable y normalización de inactividad a 15 minutos al acceder. Duración por intervalos, sin pausa ni espera de feedback.
- Cierre manual o al llegar a 30; CLOSING impide mensajes y termina tras respuesta/fallo.
- Errores y vencimiento de operación recuperables, con identificador de intento para descartar respuestas tardías.
- Borrado transaccional y cascadas; una respuesta tardía no reconstruye datos eliminados.

## Respuesta real y respaldo

Con proveedor `GEMINI` se envían los últimos 20 turnos (`PROMPT_HISTORY_LIMIT`). Ante fallo técnico, cuota agotada, límite por minuto, timeout o respuesta inválida, la respuesta se genera con el simulador y la operación queda READY con `provider:"SIMULATED"` y `fallbackReason`. Tres respaldos consecutivos (`CONSECUTIVE_FALLBACK_LIMIT`) activan `fallbackMode`, y la práctica continúa con el simulador sin volver a gastar cuota (`DEGRADED`).

Un bloqueo por políticas del proveedor no se sustituye: la operación queda FAILED con `BLOCKED` y el usuario decide reintentar. El proveedor real nunca debe responder por una práctica ya iniciada en `SIMULATED`.

## Contrato y recuperación

Rutas bajo `/api/v1/practices`: crear/listar, `/:id`, mensajes, respuestas por operación, reintentar, pausar, reanudar, finalizar, resultado y eliminar. Ver `../../docs/api.md` para ejemplos.

En modo simulado, POST de envío responde 202 después de intentar resolver la respuesta; usualmente ya estará READY. `latestReply` en el detalle permite identificar respuesta inicial/fallida. GET de una operación PENDING puede ejecutarla: esto recupera reservas que sobrevivieron a un reinicio. PROCESSING vencida pasa a FAILED y requiere reintento explícito; no hay cola externa ni worker periódico todavía.

Una FAILED puede reintentarse mientras la práctica siga activa/pausada y no se haya aceptado un turno más reciente. READY devuelve su resultado sin duplicar. Prácticas completadas no admiten respuestas adicionales. Un timeout en proveedor externo no implica cobro exactamente una vez.

## Listas y resultados

Prácticas: cursor opaco con startedAt/UUID; filtros scope=unfinished, status, difficulty, scenarioId, provider, from y to; límite 1–50. El rango se interpreta en la zona del perfil y se rechaza si es invertido o mayor a 366 días. Mensajes: secuencia ascendente, cursor numérico y límite 1–50. Cada elemento de la lista incluye `hasFeedback` sin el texto del feedback.

Resultado: métricas reales y feedback cuando existe; si no, un aviso según el estado (`INSUFFICIENT`, `NOT_AVAILABLE`, `FAILED`, `PROCESSING` o aún no solicitado). `feedbackStatus=NOT_AVAILABLE` para prácticas simuladas, incluso cerradas sin mensajes. El detalle devuelve `provider` y `providerModel` (nulo en simulado) para identificar el modo real de la práctica.

Feedback: se solicita manualmente sobre una práctica terminada; requiere proveedor real y al menos tres mensajes del usuario. La generación usa la rúbrica `beta-1` y verifica que cada cita exista en los mensajes del usuario.

Pruebas reales: `tests/practices.test.ts` cubre concurrencia de cupos/envíos, aviso/cierre, idempotencia, autorización, pausa/tiempo, fallos/reintentos, arrendamientos, borrado durante generación, snapshots y REST. No autorizar mediante UUID solamente: cada servicio verifica userId.
