# Plan técnico — Spec 003: Retroalimentación estructurada

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`). Depende de las etapas 1 y 2.

**Estado:** aprobado el 29 de noviembre de 2026, con generación manual.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `src/feedback/rubric.ts` (nuevo) | Criterios y versión de rúbrica `beta-1` | RF-8, RF-11 |
| `src/feedback/prompt.ts` (nuevo) | Instrucción, rúbrica, conversación y esquema de salida | RF-6, RF-7, RF-8 |
| `src/feedback/validation.ts` (nuevo) | Validación estructural y verificación de evidencia | RF-9, RF-10, RF-11 |
| `src/feedback/service.ts` (nuevo) | Elegibilidad, reserva, generación, persistencia y reintento | RF-1 a RF-5, RF-12 a RF-22 |
| `src/feedback/routes.ts` (nuevo) | `POST /practices/:id/feedback` y `/feedback/retry` | RF-1, RF-14, RF-16, RF-23 |
| `src/conversation/geminiClient.ts` (nuevo) | Cliente REST compartido y clasificación de errores | RF-16, RF-17 |
| `src/conversation/gemini.ts` | Reutiliza el cliente compartido | — |
| `src/feedback/gemini.ts` (nuevo) | `FeedbackProvider` con salida JSON | RF-8 |
| `src/practices/service.ts` | Incluye el feedback en el resultado | RF-20, RF-21 |
| `src/app.ts` / `src/server.ts` | Composición del servicio y rutas | — |
| `prisma/schema.prisma` + migración | Evidencia estructurada y marca de respaldo | RF-4, RF-10, RF-12 |

## Modelo de datos

La tabla `Feedback` está **vacía** (0 filas verificadas), así que se redefine sin
migración de datos.

```prisma
model Feedback {
  id            String   @id @default(uuid()) @db.Uuid
  sessionId     String   @unique @db.Uuid
  summary       String   @db.Text
  strengths     Json     // [{ "text": string, "evidence": string }]
  practiceAreas Json     // [{ "text": string, "evidence": string }]
  suggestion    String   @db.Text
  fallbackUsed  Boolean  @default(false) // la práctica usó respaldo del simulador
  model         String   @db.VarChar(120)
  promptVersion String   @db.VarChar(40)
  rubricVersion String   @db.VarChar(40)
  createdAt     DateTime @default(now()) @db.Timestamptz(3)
  session       PracticeSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
}
```

- `strengths` y `practiceAreas` pasan de `String[]` a `Json` con evidencia por
  observación (RF-10). Al no haber filas, no se pierde información.
- `fallbackUsed` registra la condición mixta sin modificar la práctica (RF-4).
- Los estados siguen en `PracticeSession.feedbackStatus`, que ya existen junto con
  `feedbackAttemptId`, `feedbackLeaseUntil` y `feedbackErrorCode`.

## Decisiones técnicas

| Decisión | Alternativa descartada | Motivo |
| --- | --- | --- |
| Cliente REST compartido en `geminiClient.ts` | Duplicar `fetch` en cada adaptador | Un solo lugar para timeout, cabeceras y clasificación de errores |
| Salida JSON con `responseMimeType: application/json` y `responseSchema` | Pedir JSON en texto libre y limpiar con expresiones regulares | El proveedor respeta el esquema y se reducen reintentos |
| Evidencia verificada por subcadena normalizada | Confiar en la cita del modelo | Impide observaciones inventadas y detecta alucinaciones |
| Reserva en `PracticeSession` con bloqueo de fila y `attemptId` | Insertar el feedback al final sin reserva | Evita dos generaciones concurrentes y resultados duplicados |
| `INSUFFICIENT` sin llamar al proveedor | Pedir feedback y descartarlo después | Ahorra cuota y responde más rápido |
| Rechazo 409 si la práctica no está `COMPLETED` | Generar con lo que haya | Cumple RN-17 y evita evaluaciones prematuras |
| Rúbrica estática versionada `beta-1` | Rúbrica generada por el modelo | Trazabilidad y resultados comparables entre prácticas |
| Enviar la conversación completa (máximo 60 mensajes) | Ventana de 20 turnos | El feedback necesita ver toda la participación del usuario; 60 mensajes caben en la cuota de tokens |

## Contrato de estados

| Situación | `feedbackStatus` | Respuesta HTTP | Cuerpo |
| --- | --- | --- | --- |
| Práctica simulada | `NOT_AVAILABLE` | 409 | `FEEDBACK_NOT_AVAILABLE` |
| Práctica no finalizada | `NOT_REQUESTED` | 409 | `PRACTICE_NOT_COMPLETED` |
| Menos de 3 mensajes `USER` | `INSUFFICIENT` | 200 | estado y aviso |
| Solicitud válida nueva | `PROCESSING` | 202 | estado y operación |
| Solicitud repetida en curso | `PROCESSING` | 202 | estado actual, sin nueva llamada |
| Ya generado | `READY` | 200 | feedback existente |
| Fallo recuperable | `FAILED` | 202 en reintento | motivo normalizado |
| Bloqueo del proveedor | `FAILED` | 202 en reintento | `BLOCKED` |

Motivos de fallo: `QUOTA`, `RATE_LIMIT`, `TIMEOUT`, `INVALID_OUTPUT`, `BLOCKED`,
`ERROR`.

## Rúbrica `beta-1`

Criterios observables, sin puntuación:

1. **Claridad:** mensajes comprensibles y completos para la situación.
2. **Cortesía y registro:** trato adecuado al personaje y al contexto.
3. **Escucha y seguimiento:** respuestas conectadas con lo que dijo el personaje.
4. **Cumplimiento del objetivo:** avance hacia el objetivo del escenario.

Cada fortaleza y cada aspecto por practicar debe citar una frase literal del usuario.
Si no hay evidencia para un criterio, se omite en lugar de rellenar.

## Prompt

1. **Sistema:** rol de evaluador de práctica comunicativa, rúbrica `beta-1`,
   prohibición de diagnósticos y puntuaciones, exigencia de evidencia literal.
2. **Contexto:** título, objetivo y dificultad del escenario.
3. **Conversación:** mensajes en orden con su rol, máximo 60.
4. **Salida:** JSON con `summary`, `strengths[]`, `practiceAreas[]` y `suggestion`.

No se envía correo, nombre, zona horaria ni identificadores.

## Validación de la salida

- `summary` 1–500 caracteres; `suggestion` 1–400.
- Máximo 3 elementos por lista; cada `text` de 1–280 caracteres.
- Cada `evidence` de 1–200 caracteres y **subcadena normalizada** de algún mensaje
  `USER` de la práctica; si no coincide, la salida se rechaza como `INVALID_OUTPUT`.
- Rechazo de términos prohibidos asociados a diagnóstico o calificación global.
- Texto saneado con `sanitizeReply` antes de persistir.

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Validación: JSON inválido, campos faltantes, listas largas, evidencia inventada | RF-8, RF-9, RF-10 |
| Detección de diagnósticos y puntuaciones | RF-11 |
| Elegibilidad: ajena, no finalizada, simulada, sin participación | RF-1 a RF-5, RF-23 |
| Generación válida persiste `READY` con modelo, prompt y rúbrica | RF-12, RF-20 |
| Repetición no vuelve a llamar al proveedor | RF-14 |
| Dos solicitudes concurrentes generan un solo resultado | RF-15 |
| Fallo técnico, cuota, timeout y bloqueo dejan `FAILED` con motivo | RF-16, RF-17 |
| Reintento tras fallo no duplica el resultado visible | RF-18 |
| Arrendamiento vencido permite nuevo intento sin duplicar | RF-19 |
| Resultado y detalle exponen estado y feedback cuando existe | RF-20, RF-21 |
| Borrado de la práctica elimina el feedback | RF-22 |
| Conversación con respaldo marca `fallbackUsed` | RF-4 |
| Prueba REST: autorización, 404 ajeno y 409 no finalizada | RF-5, RF-23 |

Ninguna prueba automatizada llama a Gemini: el proveedor de feedback se inyecta.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Evidencia inventada por el modelo | Verificación por subcadena; rechazo como `INVALID_OUTPUT` |
| Consumo de cuota por solicitudes repetidas | Reserva y retorno del estado existente sin nueva llamada |
| Latencia alta en prácticas de 30 turnos | Timeout de 120 s y estado consultable; la práctica ya está cerrada |
| Rúbrica demasiado genérica | Criterios ligados al objetivo del escenario y evidencia obligatoria |
| Resultado distinto tras reintento | Un único registro `Feedback` por práctica (`sessionId` único) |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | `service.request` | Práctica propia finalizada |
| RF-2 | Conteo previo de mensajes | Práctica con 0 y 2 mensajes |
| RF-3 | Proveedor declarado | Práctica simulada |
| RF-4 | `fallbackUsed` | Práctica degradada |
| RF-5 | `lockPractice` y 404 | Práctica ajena |
| RF-6 | `prompt.ts` | Contenido enviado |
| RF-7 | Prompt sin identidad | Revisión de payload |
| RF-8 | Esquema de salida | JSON válido |
| RF-9 | `validation.ts` | Casos inválidos |
| RF-10 | Verificación de evidencia | Cita inventada |
| RF-11 | Lista de términos prohibidos | Salida con diagnóstico |
| RF-12 | Persistencia con versiones | Registro `READY` |
| RF-13 | Estados y DTO | Consulta de cada estado |
| RF-14 | Retorno temprano | Doble solicitud |
| RF-15 | Reserva con bloqueo | Concurrencia |
| RF-16 | Clasificación de errores | Fallos simulados |
| RF-17 | `BLOCKED` sin respaldo | 403 del proveedor |
| RF-18 | `sessionId` único | Reintento |
| RF-19 | `feedbackLeaseUntil` | Arrendamiento vencido |
| RF-20 | Resultado | Feedback disponible |
| RF-21 | Aviso sin resultados | Estados no listos |
| RF-22 | Cascada | Borrado |
| RF-23 | Validación de estado | Práctica activa |
| RF-24 | DTO de detalle y resultado | Consulta de estado |
