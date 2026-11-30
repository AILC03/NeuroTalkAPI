# Plan técnico — Spec 002: Conversación real con Gemini

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`). Depende de la etapa 1.

**Estado:** aprobado el 29 de noviembre de 2026, alineado con las correcciones de la
spec: el bloqueo por seguridad no usa respaldo y la pausa conserva respuestas válidas.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `src/conversation/gemini.ts` (nuevo) | Adaptador `GeminiProvider`: construcción de la solicitud, HTTP con timeout, clasificación de errores | RF-1, RF-3, RF-11, RF-16, RF-18 |
| `src/conversation/prompt.ts` (nuevo) | Construcción del prompt y de la ventana de turnos; sin datos personales | RF-1, RF-2, RF-3 |
| `src/conversation/provider.ts` | Ampliar `ConversationInput` con el historial reciente y el motivo de intento | RF-1, RF-2 |
| `src/conversation/select.ts` | Devolver `GeminiProvider` en modo real usando clave, modelo y timeout | RF-1, RF-17 |
| `src/config/limits.ts` | `PROMPT_HISTORY_LIMIT`, `MAX_REPLY_CHARS` y motivo de degradación | RF-2, RF-4 |
| `src/practices/service.ts` | Ventana de historial, respaldo, procedencia por respuesta y regla de tres consecutivos | RF-5 a RF-10, RF-13 a RF-16 |
| `prisma/schema.prisma` + migración | Procedencia por operación y estado de degradación de la práctica | RF-7, RF-10, RF-8 |
| `src/practices/routes.ts` | Exponer origen de cada respuesta en el contrato | RF-7, RF-8 |
| `docs/api.md`, READMEs | Contrato y límites reales | — |

## Modelo de datos

```prisma
model ReplyOperation {
  // ...campos existentes (model y promptVersion ya estaban definidos)
  provider       ConversationProvider?   // quién generó la respuesta final
  fallbackReason String?  @db.VarChar(80) // QUOTA, RATE_LIMIT, TIMEOUT, EMPTY, ERROR
}

model PracticeSession {
  // ...campos existentes
  fallbackMode Boolean  @default(false)
  fallbackAt   DateTime? @db.Timestamptz(3)
}
```

- `ReplyOperation.model` ya existía y guarda el modelo usado; no se duplica la columna.
- Nulos en operaciones históricas: se interpretan como la procedencia declarada por la
  práctica (RF-10), sin reescribir datos.
- `fallbackMode` marca la degradación permanente de esa práctica tras tres respaldos
  consecutivos (RF-8).
- No se duplica el modelo en cada mensaje: el mensaje ASSISTANT se relaciona con su
  operación, que ya guarda la procedencia.

## Decisiones técnicas

| Decisión | Alternativa descartada | Motivo |
| --- | --- | --- |
| Llamada REST con `fetch` a `generateContent` | SDK `@google/genai` | Sin dependencia nueva, control exacto de `AbortSignal` para el timeout y respuesta JSON inspeccionable; el esquema de respuesta que necesitará el feedback también está disponible por REST |
| Ventana de 20 mensajes recientes | Conversación completa | Mantiene coherencia reciente y acota tokens; con 30 turnos completos el consumo por minuto crecería sin aportar contexto útil |
| Máximo de 2 000 puntos Unicode por respuesta | Sin límite | Misma regla que un mensaje USER; evita respuestas desproporcionadas y texto no controlado |
| Respaldo dentro de `processReply`, no en el proveedor | Respaldo dentro del adaptador | El adaptador debe fallar; la política de negocio y la trazabilidad pertenecen a `practices` |
| Tres respaldos consecutivos degradan la práctica | Degradar desde el primer fallo | Un fallo aislado no debe arruinar la sesión; tres seguidos indican cuota agotada o caída |
| Reintentar el proveedor si el respaldo no fue consecutivo | Degradar tras el primer fallo | La cuota por minuto se recupera; una práctica no debe quedar degradada por un pico |
| Bloqueo de seguridad termina en `FAILED`, sin respaldo | Sustituirlo por el simulador | Evita eludir las políticas del proveedor y ocultar al usuario que el contenido fue rechazado |
| `fallbackReason` en la operación | Reutilizar `errorCode` | `errorCode` describe fallos de la operación; la respuesta de respaldo termina en `READY` |
| Timeout con `AbortSignal.timeout` | Temporizador manual | Menos código y cancelación real de la conexión |

## Contrato de comportamiento

| Situación | Estado de la operación | Respuesta | Datos expuestos |
| --- | --- | --- | --- |
| Gemini responde | `READY` | Texto del modelo | `provider: GEMINI`, sin `fallbackReason` |
| Error, cuota, timeout o respuesta inválida | `READY` | Texto del simulador | `provider: SIMULATED`, `fallbackReason` |
| Bloqueo por políticas del proveedor | `FAILED` | Ninguna; reintento explícito | `errorCode: BLOCKED`, sin respaldo |
| Tres respaldos consecutivos | `READY` | Simulador en los turnos restantes | `fallbackMode: true` en la práctica |
| Práctica en `SIMULATED` | `READY` | Simulador | `provider: SIMULATED` |

Los motivos se normalizan a un conjunto cerrado: `QUOTA`, `RATE_LIMIT`, `TIMEOUT`,
`EMPTY`, `BLOCKED`, `ERROR`. Nunca se propaga el mensaje del proveedor.

## Prompt

Estructura del contenido enviado:

1. **Instrucción de sistema:** personaje, situación, objetivo, dificultad y reglas de
   tono. Sin instrucciones internas del catálogo visibles al cliente.
2. **Contexto permitido:** solo campos configurados por el escenario.
3. **Historial:** hasta 20 mensajes recientes, alternando USER y ASSISTANT, empezando
   por un turno USER.
4. **Turno actual:** último mensaje USER.

No se incluyen correo, nombre, zona horaria, identificadores ni marcas de tiempo.

## Clasificación de errores

| Respuesta del proveedor | Motivo |
| --- | --- |
| 429 con detalle de cuota diaria | `QUOTA` |
| 429 por límite por minuto | `RATE_LIMIT` |
| 400/403 por filtro de seguridad | `BLOCKED` (falla, sin respaldo) |
| 5xx, red o `AbortError` | `TIMEOUT` si fue abortado; `ERROR` en otro caso |
| 200 sin texto o texto solo de espacios | `EMPTY` (respaldo) |

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Constructor del prompt: ventana, orden, exclusión de datos personales | RF-2, RF-3 |
| Adaptador con `fetch` sustituido: 200, 429 cuota, 429 por minuto, 403, 5xx, aborto, vacío | RF-1, RF-4, RF-16, RF-18, RF-19 |
| Bloqueo de seguridad deja `FAILED` con motivo `BLOCKED` y no genera respuesta simulada | RF-19 |
| Respuesta válida no genera segunda respuesta ni duplica secuencia | RF-5 |
| Fallo del proveedor deja `READY` con `provider: SIMULATED` y `fallbackReason` | RF-6, RF-7 |
| Tres respaldos consecutivos activan `fallbackMode` y aviso | RF-8 |
| Respaldo no consecutivo vuelve a intentar Gemini | RF-9 |
| Reinicio con operación `PROCESSING` recupera por arrendamiento | RF-12 |
| Pausa, cierre y borrado durante la espera no resucitan datos | RF-11, RF-13, RF-14 |
| Pausa durante la espera conserva una respuesta válida sin reactivar el tiempo | RF-20 |
| Modo `SIMULATED` no ejecuta `fetch` | RF-17 |
| Respuestas y logs sin clave ni conversación | RF-18 |

Ninguna prueba automatizada usa la API real: el transporte se inyecta.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Cuota diaria de 500 solicitudes | Respaldo identificado y registro de motivos; la demostración consume ~31 por práctica |
| Latencia superior al timeout | 120 s con arrendamiento de 150 s y operación recuperable |
| Respuestas del modelo con formato inesperado | Validación de texto, longitud y vacío antes de persistir |
| Cambio de comportamiento del proveedor | Un solo módulo concentra la llamada; el contrato `ConversationProvider` no cambia |
| Mezcla de modos en una práctica | `provider` por operación, `fallbackMode` y aviso al cliente |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | `GeminiProvider` | Adaptador con transporte falso |
| RF-2 | `prompt.ts` | Ventana y exclusión de identidad |
| RF-3 | Validación y texto plano | Respuesta con HTML/etiquetas |
| RF-4 | Validación de longitud y vacío | Respuesta vacía y excedida |
| RF-5 | `processReply` existente | Envío idempotente |
| RF-6 | Respaldo en `processReply` | Fallo con respuesta de respaldo |
| RF-7 | DTO y operación | `provider` y `fallbackReason` |
| RF-8 | `fallbackMode` | Tres fallos consecutivos |
| RF-9 | Contador de consecutivos | Fallo aislado y nuevo intento |
| RF-10 | `provider` por operación | Operaciones históricas nulas |
| RF-11 | Arrendamiento y `attemptId` | Resultado tardío descartado |
| RF-12 | `normalize` y reintento | Reinicio simulado |
| RF-13 | Estado de práctica | Pausa durante generación |
| RF-14 | `completeClosing` | Cierre con operación pendiente |
| RF-15 | Límites existentes | Turno 31 rechazado |
| RF-16 | Clasificación 429 | Cuota agotada |
| RF-17 | `select.ts` | Simulado sin `fetch` |
| RF-18 | Sin logs de contenido | Revisión de respuestas |
| RF-19 | `BLOCKED` como fallo sin respaldo | 403 del proveedor |
| RF-20 | Persistencia sin reactivar tiempo | Pausa durante generación |
