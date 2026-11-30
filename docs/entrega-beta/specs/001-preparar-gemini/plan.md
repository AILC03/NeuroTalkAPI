# Plan técnico — Spec 001: Preparar Gemini sin costo

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`). No incluye la generación de respuestas reales, que pertenece a la
etapa 2.

## Alcance de este plan

Se deja el sistema capaz de:

1. Representar `GEMINI` como proveedor válido y conservar `SIMULATED` por defecto.
2. Validar la configuración del modo real al arrancar, sin filtrar valores.
3. Registrar en cada práctica el proveedor y el modelo usado.
4. Garantizar que el timeout del proveedor nunca alcance el arrendamiento de la
   operación.

**No incluye:** cliente HTTP del proveedor, construcción del prompt, manejo de
respuestas del modelo ni pruebas con la API real.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `prisma/schema.prisma` | Añadir `GEMINI` al enum y `providerModel` en la práctica | RF-1, RF-6, RF-7 |
| `prisma/migrations/<nueva>/migration.sql` | Migración versionada sin pérdida de datos | RF-7 |
| `src/config/limits.ts` (nuevo) | Constantes compartidas: `REPLY_LEASE_MS = 150_000` | RF-12 |
| `src/config/env.ts` | Variables nuevas y validación cruzada del modo real | RF-1, RF-2, RF-3, RF-4, RF-5, RF-12 |
| `src/practices/state.ts` | Reexportar el arrendamiento desde `config/limits` | RF-12 |
| `src/practices/service.ts` | Persistir `provider` y `providerModel` al crear la práctica | RF-6, RF-8 |
| `src/app.ts` | Health reporta el proveedor activo, no un valor fijo | RF-8 |
| `src/server.ts` | Seleccionar proveedor desde configuración; error claro si falta implementación | RF-2, RF-3, RF-5 |
| `.env.example` | Documentar las variables nuevas sin valores reales | RF-2, RF-9 |
| `src/config/README.md`, `src/conversation/README.md`, `src/practices/README.md` | Actualizar reglas y variables | — |

El proveedor de Gemini (`src/conversation/gemini.ts`) **no se crea en esta etapa**.
`server.ts` compondrá el proveedor simulado y, si se solicita `GEMINI` sin
implementación disponible, abortará el arranque con mensaje explícito en lugar de
degradar en silencio.

## Modelo de datos

```prisma
enum ConversationProvider {
  SIMULATED
  GEMINI
  OPENAI   // conservado para no romper datos históricos
}

model PracticeSession {
  // ...campos existentes
  providerModel String? @db.VarChar(120)
}
```

- `providerModel` es opcional: las prácticas simuladas existentes quedan en `null`
  sin reescritura (RF-7).
- `provider` conserva su valor por defecto `SIMULATED` (RF-1).
- No se agregan índices: el filtro por proveedor se apoyará en el índice existente
  `(userId, status)` hasta que la etapa 4 mida lo contrario.

**Migración:** `ALTER TYPE "ConversationProvider" ADD VALUE 'GEMINI';` y
`ALTER TABLE "PracticeSession" ADD COLUMN "providerModel" VARCHAR(120);`.
El valor nuevo del enum no se usa dentro de la misma transacción de la migración.

## Decisiones técnicas

| Decisión | Alternativa descartada | Motivo |
| --- | --- | --- |
| Constante de arrendamiento en `src/config/limits.ts`, importada por `practices` | Importar `practices/state` desde `env.ts` | Evita dependencia invertida de `config` hacia un módulo de dominio |
| Reexportar `REPLY_LEASE_MS` desde `practices/state.ts` | Cambiar todos los imports existentes | Mantiene compatibilidad y un solo origen del valor |
| Validar la coherencia timeout/arrendamiento en `env.ts` | Validarla solo en `server.ts` | Queda cubierta por pruebas unitarias de configuración |
| Variables `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | Una sola variable JSON | Zod valida cada campo con mensaje claro y sin imprimir valores |
| Validación condicional: las variables solo son obligatorias cuando `CONVERSATION_PROVIDER=GEMINI` | Exigirlas siempre | Permite desarrollo y pruebas con simulador sin clave |
| `providerModel` en `PracticeSession` | Guardarlo en `ReplyOperation` | El modelo pertenece a la práctica, no a un intento de respuesta concreto |
| Health expone el proveedor activo | Mantener `mode: "SIMULATED"` fijo | Evita que la operación crea estar en un modo que no está activo |

## Contrato de configuración

| Variable | Obligatoria | Valor / regla |
| --- | --- | --- |
| `CONVERSATION_PROVIDER` | No | `SIMULATED` (por defecto) o `GEMINI` |
| `GEMINI_API_KEY` | Solo en modo `GEMINI` | Cadena no vacía; nunca se registra |
| `GEMINI_MODEL` | Solo en modo `GEMINI` | 1–120 caracteres; se documenta `gemini-3.8-flash` |
| `GEMINI_TIMEOUT_MS` | Solo en modo `GEMINI` | Entero entre 5 000 y 120 000; debe ser menor que `REPLY_LEASE_MS` |

Mensajes de error: nombran la variable afectada, nunca su contenido.

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Tabla de casos de `parseEnv`: proveedor inválido, clave faltante, modelo vacío, timeout fuera de rango o ≥ arrendamiento | RF-1, RF-2, RF-3, RF-5, RF-12 |
| `parseEnv({})` mantiene `SIMULATED` y no exige clave | RF-4 |
| Configuración `GEMINI` completa produce `provider`, `model` y `timeoutMs` normalizados | RF-2 |
| Health devuelve el proveedor configurado | RF-8 |
| Práctica creada con simulador conserva `SIMULATED` y `providerModel: null` | RF-1, RF-6, RF-7 |
| Migración aplicada sobre base de pruebas: enum admite `GEMINI` y columnas existen | RF-7 |
| Revisión de respuestas y logs con clave configurada: sin aparición del valor | RF-9, RF-10 |

Las pruebas con Gemini real se posponen a la etapa 2; aquí solo se valida
configuración, esquema y trazabilidad.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| `ALTER TYPE ... ADD VALUE` falla según la versión de PostgreSQL | Verificar la versión antes de migrar y no usar el valor nuevo en la misma migración |
| Divergencia entre arrendamiento y timeout al cambiar valores | Validación en arranque (RF-12) y constante única |
| Confusión entre proveedor solicitado y disponible | Abortar el arranque si el proveedor real no está implementado |
| Cuota gratuita desconocida hasta abrir AI Studio | Registro manual de cuota con fecha en la documentación de entrega |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | Enum y valor por defecto | Casos de `parseEnv`; práctica simulada |
| RF-2 | `env.ts` condicional | Configuración completa válida |
| RF-3 | `env.ts` + `server.ts` | Casos de configuración incompleta |
| RF-4 | `env.ts` | `parseEnv({})` |
| RF-5 | `env.ts` enum cerrado | Proveedor inválido |
| RF-6 | `service.create` + `providerModel` | Práctica persistida |
| RF-7 | Migración | Verificación en base de pruebas |
| RF-8 | `app.ts` health y detalle de práctica | Respuesta del endpoint |
| RF-9 | Sin serializar clave en config ni health | Revisión de respuestas y logs |
| RF-10 | Códigos de error propios | Se completa en etapa 2 con el cliente real |
| RF-11 | Registro manual de cuota | Documentación de entrega |
| RF-12 | `config/limits.ts` + validación | Casos de timeout |
