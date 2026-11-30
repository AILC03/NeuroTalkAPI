# Plan técnico — Spec 004: Historial avanzado y estadísticas

Traduce la [spec](spec.md) aprobada al diseño concreto. Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 3.

**Estado:** aprobado el 29 de noviembre de 2026.

## Estructura de módulos

| Archivo | Responsabilidad | RF |
| --- | --- | --- |
| `src/config/limits.ts` | `STATISTICS_DEFAULT_DAYS = 30`, `STATISTICS_MAX_DAYS = 366` | RF-7, RF-15 |
| `src/statistics/time.ts` (nuevo) | Conversión entre fecha local del perfil e instantes UTC, con soporte de DST | RF-3, RF-4, RF-10 |
| `src/statistics/service.ts` (nuevo) | Agregaciones y armado de la respuesta | RF-7 a RF-17 |
| `src/statistics/routes.ts` (nuevo) | `GET /statistics` con validación de período y proveedor | RF-2, RF-7 |
| `src/practices/service.ts` | Filtros `provider`, `from`, `to` y `hasFeedback` en la lista | RF-1 a RF-6 |
| `src/practices/routes.ts` | Validación de los nuevos parámetros | RF-2, RF-3 |
| `src/app.ts` / `src/server.ts` | Composición de las rutas de estadísticas | — |
| `docs/api.md`, `src/README.md` | Contrato y mapa de carpetas | — |

## Contrato de entrada

### `GET /api/v1/practices`

| Parámetro | Regla |
| --- | --- |
| `provider` | `SIMULATED` o `GEMINI` |
| `from`, `to` | Fecha `YYYY-MM-DD` o fecha-hora ISO con desplazamiento |
| `status`, `difficulty`, `scenarioId` | Ya existentes |
| `limit`, `cursor` | Ya existentes; se mantiene el cursor opaco |

- Intervalo `[from, to)` en la zona horaria del perfil.
- `from >= to` → 400.
- Rango mayor a 366 días → 400.
- Fecha sin hora se interpreta como inicio del día local.

### `GET /api/v1/statistics`

| Parámetro | Regla |
| --- | --- |
| `provider` | Obligatorio: `SIMULATED` o `GEMINI` |
| `from`, `to` | Opcionales; por defecto últimos 30 días en la zona del perfil |

## Contrato de respuesta

```json
{
  "period": { "from": "2026-10-31T07:00:00.000Z", "to": "2026-11-30T07:00:00.000Z", "timeZone": "America/Tijuana" },
  "provider": "GEMINI",
  "eligibleDefinition": "Práctica propia finalizada con al menos un mensaje del usuario",
  "totals": { "practices": 1, "seconds": 320 },
  "activity": [{ "date": "2026-11-29", "practices": 1, "seconds": 320 }],
  "byCategory": [{ "category": "WORK", "practices": 1, "seconds": 320 }],
  "byDifficulty": [{ "difficulty": "MEDIUM", "practices": 1, "seconds": 320 }],
  "frequentScenario": { "scenarioId": "...", "title": "Entrevista de trabajo", "practices": 1 },
  "frequentScenarioTie": false
}
```

- Categorías y dificultades se devuelven como listas, no como porcentajes.
- Sin datos: `totals` en ceros, listas vacías y `frequentScenario: null`.
- `period.from`/`to` son instantes UTC; `timeZone` explica la conversión.

## Decisiones técnicas

| Decisión | Alternativa descartada | Motivo |
| --- | --- | --- |
| Conversión de zona con `Intl.DateTimeFormat` | Fijar UTC o pedir el desplazamiento al cliente | El servidor aplica la zona del perfil y tolera DST sin dependencias nuevas |
| Aceptar fecha sola o fecha-hora con desplazamiento | Solo fecha-hora | El cliente web puede enviar `YYYY-MM-DD` sin calcular límites |
| Agregación en SQL parametrizado | Cargar prácticas y calcular en Node | Cumple rendimiento y evita duplicar la regla de duración |
| Duración calculada con los intervalos de actividad | `finishedAt - startedAt` | Excluye pausas y espera de feedback (RN-20) |
| `provider` obligatorio en estadísticas | Devolver todos los modos juntos | Separa simulado y real de forma explícita |
| `hasFeedback` booleano en la lista | Enviar el feedback completo | La lista no debe crecer con textos largos |
| Empate marcado con `frequentScenarioTie` | Elegir uno arbitrariamente | Evita conclusiones falsas sobre el escenario dominante |

## Regla de práctica elegible

Cuenta una práctica cuando:

1. Pertenece al solicitante.
2. Está en `COMPLETED`.
3. Tiene al menos un mensaje `USER`.
4. Su `provider` coincide con el parámetro.
5. Su `startedAt` cae en `[from, to)`.

No cuentan prácticas eliminadas, `ACTIVE`, `PAUSED`, `CLOSING` ni finalizadas sin
participación del usuario.

## Duración

Suma de intervalos `PracticeActivity` por práctica, con el intervalo abierto cerrado en
`min(ahora, lastInteractionAt + 15 min)`. Nunca se usa `finishedAt - startedAt`, porque
incluye pausas.

## Estrategia de pruebas

| Prueba | Cubre |
| --- | --- |
| Conversión de zona: día local a UTC, cambio de DST, zona inválida | RF-4, RF-10 |
| Historial: filtros combinados, rango invertido y rango excesivo | RF-2, RF-3 |
| Historial: `hasFeedback` verdadero y falso | RF-5 |
| Paginación con filtros mantiene orden y `nextCursor` | RF-1, RF-6 |
| Estadísticas: sin datos devuelve ceros y listas vacías | RF-14 |
| Estadísticas: excluye sin participación, no finalizadas, eliminadas y otro proveedor | RF-7, RF-8, RF-16 |
| Estadísticas: totales y segundos coinciden con datos conocidos | RF-9 |
| Actividad por día en hora local | RF-10 |
| Distribución por categoría y dificultad | RF-11 |
| Escenario frecuente y empate explícito | RF-12, RF-13 |
| Respuesta incluye período, zona y definición | RF-15 |
| REST: 401 sin sesión, 400 con parámetros inválidos | RF-2, RF-7 |

Los datos de prueba se crean y eliminan por la propia suite; no se truncan tablas.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Zona horaria mal aplicada en DST | Pruebas con fechas de cambio de horario y comparación de instantes |
| Consultas lentas con historial grande | Agregación en SQL e índices existentes `(userId, finishedAt)` y `(userId, status)` |
| Cifras distintas entre historial y estadísticas | Una sola definición de elegibilidad y pruebas cruzadas |
| Interpretación de métricas como progreso | Texto de respuesta y documentación con definición explícita |

## Trazabilidad de requisitos

| RF | Implementación | Prueba |
| --- | --- | --- |
| RF-1 | Lista paginada existente | Orden con filtros |
| RF-2 | `routes.ts` de prácticas | Entradas válidas e inválidas |
| RF-3 | Validación de rango | Rango invertido |
| RF-4 | `statistics/time.ts` | DST y zona |
| RF-5 | Campo `hasFeedback` | Con y sin feedback |
| RF-6 | Cursor existente | Página siguiente |
| RF-7 | Parámetro obligatorio | Omisión y valor inválido |
| RF-8 | Filtro de elegibilidad | Datos mixtos |
| RF-9 | Agregado de segundos | Datos conocidos |
| RF-10 | Agrupación por día local | Fechas en dos zonas |
| RF-11 | `groupBy` por categoría y dificultad | Distribución |
| RF-12 | Escenario más frecuente | Datos con conteo |
| RF-13 | `frequentScenarioTie` | Empate |
| RF-14 | Respuesta vacía | Sin datos |
| RF-15 | Cabecera de período | Contrato |
| RF-16 | Filtro por `userId` y borrado | Datos ajenos |
| RF-17 | Textos y documentación | Revisión de respuesta |
