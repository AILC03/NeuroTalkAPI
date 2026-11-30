# Contrato REST preliminar

Base `/api/v1`, JSON UTF-8, fechas ISO 8601 UTC, UUID. **Contrato parcialmente implementado:** health, autenticación/perfil, escenarios, prácticas, mensajes/operaciones y resultado básico ya están implementados y probados con PostgreSQL local. Feedback real, estadísticas, correo y filtros avanzados indicados como Beta siguen pendientes. Ver `registro-desarrollo.md` para evidencias.

El cliente web puede configurar `EXPO_PUBLIC_API_URL` con el dominio del backend o con el dominio terminado en `/api/v1`; la implementación normaliza el prefijo en el repositorio hermano. Render debe expedir el origen permitido mediante `CLIENT_ORIGINS` sin barra final.

## Particularidades de la implementación actual

- Catálogo y prácticas requieren Bearer y sesión vigente. El catálogo devuelve sus nueve elementos con `nextCursor:null`; no expone guiones ni instrucciones internas.
- POST de prácticas devuelve directamente el objeto práctica (201 nueva / 200 reintento). Su detalle incluye `latestReply:{id,status,errorCode}` para identificar también la operación inicial.
- Lista de prácticas acepta scope=unfinished, status, difficulty, scenarioId, limit y cursor. No combinar scope y status. `from`, `to` y provider aún no están implementados y se rechazan como entrada desconocida.
- Paginación de prácticas por startedAt/UUID descendentes con cursor opaco; mensajes por sequence ascendente con cursor numérico.
- POST de mensaje devuelve 202 después de intentar la respuesta simulada; puede estar READY al responder. El cliente puede consultar la operación para recuperar una reserva PENDING después de reinicio.
- La respuesta expiró si PROCESSING supera su arrendamiento de 150 segundos; pasa a FAILED. Reintento explícito solo en práctica activa/pausada y sin un turno posterior (`REPLY_SUPERSEDED` si ya continuó). READY no genera duplicados.
- Con proveedor `GEMINI`, un fallo técnico, cuota agotada, límite por minuto, timeout o respuesta inválida se sustituye por una respuesta del simulador: la operación queda READY con `provider:"SIMULATED"` y `fallbackReason` (`QUOTA`, `RATE_LIMIT`, `TIMEOUT`, `EMPTY`, `ERROR`). Tres respaldos consecutivos activan `fallbackMode:true` y el resto de la práctica usa el simulador con `DEGRADED`.
- Un bloqueo por políticas del proveedor no se sustituye: la operación queda FAILED con `errorCode:"BLOCKED"` y puede reintentarse.
- Cada respuesta indica su origen: `provider` y `fallbackReason` en la operación y en los mensajes ASSISTANT; `null` en mensajes USER.
- Resultado básico devuelve `{practice,feedback:null,notice}` sin feedback ficticio. El modo de IA real sigue deshabilitado.

Login recibe además `platform: "web" | "android"`. Refresh recibe `{platform, refreshToken?}`; web usa cookie y no acepta el token del cuerpo como credencial. Web login/refresh requieren Origin permitido y `X-CSRF-Token: 1` (marcador, no secreto). `GET /users/me` y `PATCH` devuelven el objeto usuario directamente. Logout exige Bearer vigente; repetir con uno ya revocado devuelve 401 aunque el efecto de revocar sea idempotente.

Autorización `Authorization: Bearer <accessToken>` excepto registro/login/refresh y acciones de correo. Consultar identidad desde el token, nunca aceptar `userId` arbitrario en el cuerpo. Comprobar sesión de autenticación vigente y propietario en cada recurso.

## Convenciones

- Errores: `{ "error": { "code": "PRACTICE_LIMIT_REACHED", "message": "Finaliza o elimina una práctica para continuar.", "requestId": "..." } }`.
- 400: entrada inválida; 401: acceso ausente/caducado; 404: inexistente o ajeno; 409: estado/conflicto/idempotencia; 429: límite de solicitudes; 503: dependencia temporalmente no disponible. No devolver mensajes internos de SQL o del proveedor.
- Listas: `{ items: [], nextCursor: null }`. `limit` predeterminado 20, máximo 50. Cursor opaco y orden estable por fecha + UUID; mensajes por `sequence` ascendente.
- Propuesta de entradas: nombre 1–80 caracteres; correo válido hasta 254, normalizado; contraseña 12 caracteres mínimo y máximo 72 bytes UTF-8 por bcrypt, sin truncamiento silencioso. No recortar la contraseña.
- Contexto personalizado: objeto con claves permitidas por escenario, cada texto hasta 500 caracteres; no es un prompt del sistema.
- `clientRequestId` y `clientMessageId` son UUID generados una vez en el cliente y reutilizados al reintentar. Misma clave y otra carga → 409 `IDEMPOTENCY_CONFLICT`.

## Autenticación y perfil

| Método y ruta | Entrada / resultado | Entrega |
| --- | --- | --- |
| POST `/auth/register` | `{displayName,email,password}` → 201 `{user}`; 409 si correo duplicado | Avance 2 |
| POST `/auth/login` | `{email,password}` → 200 `{user,accessToken,expiresIn}` y refresh según plataforma; 401 genérico si inválido | Avance 2 |
| POST `/auth/refresh` | Refresh vigente → nuevo access y refresh rotado; 401 si revocado | Avance 2 |
| POST `/auth/logout` | Revocar sesión actual y borrar cookie/credencial local → 204; idempotente | Avance 2 |
| GET `/users/me` | 200 `{id,displayName,email,timeZone,emailVerifiedAt}` | Avance 2 |
| PATCH `/users/me` | `{displayName?,timeZone?}` → usuario propio actualizado; validar zona IANA | Avance 2 |
| DELETE `/users/me` | `{password}` como reautenticación propuesta → 204 y borrar dependientes | Avance 2 |
| POST `/auth/verification/request` | Cuenta autenticada → 202 sin token en respuesta | Beta |
| POST `/auth/verification/confirm` | `{token}` → 204; inválido/caducado/consumido → 400 | Beta |
| POST `/auth/password-reset/request` | `{email}` → siempre 202 con mensaje genérico | Beta |
| POST `/auth/password-reset/confirm` | `{token,newPassword}` → 204, consumir y revocar sesiones | Beta |

`user` nunca incluye hash, tokens de acción ni consentimientos internos. Registro no crea login implícito en esta propuesta. Avance 2 admite correo sin verificar; Beta exigirá verificación para comenzar nuevas prácticas (propuesta técnica a confirmar al implementar correo).

Web: access token en memoria y refresh en cookie HttpOnly/Secure. Android: refresh en almacenamiento seguro. El endpoint de refresh se adapta al transporte, nunca expone cookie HttpOnly a JavaScript. Ver ADR-003 para implicaciones entre dominios.

## Escenarios

| Método y ruta | Resultado |
| --- | --- |
| GET `/scenarios?category=WORK&search=entrevista` | Catálogo activo, versión vigente por escenario; filtros opcionales |
| GET `/scenarios/:scenarioId` | Versión vigente: título, categoría, descripción, objetivo, personaje, iniciador, duración estimada y campos configurables |

Categorías: WORK, ACADEMIC, DAILY. Dificultad: EASY, MEDIUM, HARD. Idioma inicial fijo `es`. No exponer instrucciones internas ni guiones completos en la consulta pública del escenario.

## Prácticas y mensajes

| Método y ruta | Entrada / resultado |
| --- | --- |
| POST `/practices` | `{clientRequestId,scenarioId,difficulty,customContext:{}}` → 201 práctica; 200 si reintento idéntico; 409 si cinco pendientes |
| GET `/practices?scope=unfinished` | Lista propia mínima para reanudar; incluye ACTIVE/PAUSED/CLOSING y estado normalizado por inactividad |
| GET `/practices/:id` | Datos propios, contadores, advertencia, operación pendiente y estado de feedback; no snapshot interno completo |
| GET `/practices/:id/messages?cursor=...` | Mensajes propios ordenados con secuencia y estado de respuesta separado |
| POST `/practices/:id/messages` | `{clientMessageId,content}` → 202 `{message,replyOperationId,practice}`; mismo envío no duplica |
| GET `/practices/:id/replies/:operationId` | Estado PENDING/PROCESSING/READY/FAILED; mensaje ASSISTANT si listo |
| POST `/practices/:id/replies/:operationId/retry` | Reintenta operación fallida recuperable → 202; lista → 200; pendiente → 409 o devolver operación actual sin duplicar |
| POST `/practices/:id/pause` | `{reason:"USER_REQUEST"}` o LEFT_CHAT → 200; repetición mantiene pausa |
| POST `/practices/:id/resume` | 200 práctica activa; COMPLETED/CLOSING → 409 |
| POST `/practices/:id/finish` | 200 si terminó o ya estaba terminada; 202 si CLOSING; no duplicar cierre |
| DELETE `/practices/:id` | 204; borrar dependientes y descartar generación tardía; inexistente/ajena → 404 |

Creación reserva una operación inicial solo si inicia ASSISTANT. USER inicia sin operación; se muestra una instrucción de interfaz. El proveedor se selecciona en el servidor, no mediante un parámetro arbitrario del cliente.

Ejemplo de representación:

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "scenarioTitle": "Entrevista de trabajo",
  "difficulty": "MEDIUM",
  "provider": "GEMINI",
  "providerModel": "gemini-3.5-flash-lite",
  "fallbackMode": false,
  "status": "ACTIVE",
  "userMessageCount": 25,
  "remainingUserMessages": 5,
  "limitWarning": true,
  "practiceDurationSeconds": 320,
  "feedbackStatus": "NOT_AVAILABLE"
}
```

El cliente puede mostrar el contador desde el 25 en adelante; no depende de una notificación efímera que se pierde al recargar. La duración y los contadores autoritativos vienen del servidor.

Conflictos específicos: `PRACTICE_LIMIT_REACHED`, `PRACTICE_PAUSED`, `PRACTICE_CLOSED`, `REPLY_PENDING`, `MESSAGE_LIMIT_REACHED`, `IDEMPOTENCY_CONFLICT`. Un envío repetido se reconoce antes de rechazar por cierre, para que el mensaje 30 pueda recuperarse tras perder su respuesta HTTP.

## Beta: resultados, historial y estadísticas

| Método y ruta | Resultado |
| --- | --- |
| GET `/practices/:id/result` | Métricas reales y `feedback` cuando existe; si no, `notice` con el estado |
| POST `/practices/:id/feedback` | Solo COMPLETED/GEMINI; reserva → 202; `READY` existente → 200; `INSUFFICIENT` → 200; no finalizada o simulada → 409 |
| POST `/practices/:id/feedback/retry` | Solo desde `FAILED` → 202; sin fallo previo → 409 `FEEDBACK_NOT_RETRYABLE` |
| GET `/practices?status=COMPLETED&difficulty=MEDIUM&scenarioId=...&provider=GEMINI&from=...&to=...` | Historial paginado con filtros y `hasFeedback` por elemento |
| GET `/statistics?provider=SIMULATED&from=...&to=...` | Métricas propias por proveedor, con período, zona horaria y definición de elegibilidad |

Feedback: `{summary, strengths:[{text,evidence}], practiceAreas:[{text,evidence}], suggestion, fallbackUsed, model, rubricVersion}`. Cada `evidence` es una cita literal de un mensaje del usuario; si no se verifica, la generación falla con `INVALID_OUTPUT`. Motivos de fallo: `QUOTA`, `RATE_LIMIT`, `TIMEOUT`, `INVALID_OUTPUT`, `BLOCKED`, `ERROR`.

Historial: `from` y `to` aceptan `YYYY-MM-DD` o fecha-hora ISO con desplazamiento; el intervalo es `[from,to)` y se interpreta en la zona horaria del perfil. Rango invertido o mayor a 366 días → 400.

Estadísticas: `provider` es obligatorio para no mezclar simuladas y reales; sin período se usan los últimos 30 días, con máximo de 366. Respuesta: `period`, `provider`, `eligibleDefinition`, `totals{practices,seconds}`, `activity[{date,practices,seconds}]`, `byCategory`, `byDifficulty`, `frequentScenario`, `frequentScenarioTie`. La duración excluye pausas y solo cuentan prácticas finalizadas con al menos un mensaje del usuario. Sin datos → ceros, listas vacías y `frequentScenario:null`; el empate se marca, no se oculta.

## Límites y operación

Se implementará rate limiting para login, registro, mensajes y acciones de correo. Valores concretos quedan como configuración a medir, no como restricciones del dominio aprobadas. Polling de operaciones con espera creciente; sin WebSockets/SSE en el Avance 2. No prometer procesamiento duradero con tareas solo en memoria: persistir operaciones y recuperarlas tras reiniciar Render.
