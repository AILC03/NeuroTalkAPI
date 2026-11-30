# statistics — historial avanzado y métricas

## Archivos

- `time.ts`: conversión entre fecha local del perfil e instantes UTC. `localDayStart` resuelve el inicio del día con dos pasadas para tolerar cambios de horario; `parseRange` aplica el período predeterminado de 30 días y el máximo de 366.
- `service.ts`: agregaciones en SQL parametrizado con una sola definición de práctica elegible.
- `routes.ts`: `GET /api/v1/statistics` con `provider` obligatorio.

## Reglas

- Solo prácticas propias, `COMPLETED`, con al menos un mensaje `USER` y del proveedor solicitado.
- La duración se calcula sumando intervalos de `PracticeActivity`, con el intervalo abierto cerrado en `min(ahora, lastInteractionAt + 15 min)`. Nunca `finishedAt - startedAt`, para excluir pausas.
- La actividad diaria usa la zona horaria del perfil; solo se devuelven días con práctica.
- Distribuciones por categoría y dificultad como conteos, no porcentajes.
- Escenario más frecuente con `frequentScenarioTie` cuando dos empatan; desempate alfabético estable.
- Sin datos: ceros, listas vacías y `frequentScenario: null`. Nunca porcentajes inventados.
- No se mezclan proveedores ni se comparan usuarios.

## Respuesta

`period`, `provider`, `eligibleDefinition`, `totals`, `activity`, `byCategory`,
`byDifficulty`, `frequentScenario`, `frequentScenarioTie`. `period.from` y `to` son
instantes UTC; `timeZone` explica la conversión.

## Pruebas

`tests/statistics-time.test.ts` cubre zona horaria, DST y validación de rangos.
`tests/statistics.test.ts` verifica totales, duración sin pausas, exclusión de
prácticas sin participación o eliminadas, distribución, empate y la ruta REST con
autorización. Los datos se crean y eliminan por la propia suite; no se truncan tablas.
