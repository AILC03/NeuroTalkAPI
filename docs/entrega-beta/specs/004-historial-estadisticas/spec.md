# Spec 004 — Historial avanzado y estadísticas

Etapa 4 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 3.

## Contexto y objetivo

El historial ya permite filtrar por estado, dificultad y escenario, pero no por rango
de fechas ni proveedor. Las estadísticas no existen en el backend: el cliente las
calcula cargando todas las páginas de prácticas finalizadas, lo que no escala y
duplica reglas de negocio.

El objetivo es que el backend entregue historial filtrado y métricas agregadas,
separando prácticas simuladas y reales, respetando la zona horaria del perfil y sin
inferir mejoras de comunicación.

## Usuarios / actores

- **Usuario de la Beta:** consulta prácticas anteriores y su actividad.
- **Profesor:** observa la demostración con datos ficticios.
- **Servicio backend:** filtra, agrega y devuelve métricas propias del solicitante.

## Historias de usuario

- H1: Como usuario quiero encontrar una práctica anterior por fecha, escenario,
  dificultad, estado o modo para revisarla.
- H2: Como usuario quiero ver cuántas prácticas completé y cuánto tiempo practiqué en
  un período, sin mezclar sesiones simuladas con reales.
- H3: Como usuario quiero que las fechas y los días coincidan con mi zona horaria.
- H4: Como responsable quiero métricas descriptivas, no conclusiones sobre mi capacidad
  comunicativa.

## Requisitos funcionales (criterios de aceptación en EARS)

### Historial

- **RF-1:** CUANDO se consulte el historial, EL SISTEMA devolverá solo prácticas propias
  con paginación estable por fecha de inicio y UUID descendentes.
- **RF-2:** EL SISTEMA aceptará filtros `status`, `difficulty`, `scenarioId`, `provider`,
  `from`, `to`, `limit` y `cursor`, rechazando entradas desconocidas.
- **RF-3:** EL SISTEMA interpretará el intervalo como `[from, to)` y rechazará un rango
  invertido o vacío con 400.
- **RF-4:** CUANDO se aplique un filtro temporal, EL SISTEMA lo evaluará en la zona
  horaria del perfil y no en UTC por defecto.
- **RF-5:** EL SISTEMA devolverá en cada elemento la disponibilidad de feedback, sin
  incluir el texto del feedback en la lista.
- **RF-6:** EL SISTEMA permitirá combinar filtros y mantendrá `nextCursor: null` cuando
  no haya más resultados.

### Estadísticas

- **RF-7:** CUANDO se consulten estadísticas, EL SISTEMA exigirá un proveedor explícito
  (`SIMULATED` o `GEMINI`) y no mezclará modos en una misma respuesta.
- **RF-8:** EL SISTEMA contará solo prácticas propias, finalizadas, con al menos un
  mensaje `USER` y no eliminadas.
- **RF-9:** EL SISTEMA devolverá el total de prácticas elegibles y la suma de segundos de
  práctica, excluyendo pausas y espera de feedback.
- **RF-10:** EL SISTEMA devolverá la actividad por día dentro del período, con la fecha
  local del perfil y las prácticas y segundos correspondientes.
- **RF-11:** EL SISTEMA devolverá la distribución por categoría y por dificultad de las
  prácticas elegibles.
- **RF-12:** EL SISTEMA devolverá el escenario más frecuente con su número de prácticas,
  o `null` cuando no haya datos.
- **RF-13:** SI dos escenarios empatan en frecuencia, ENTONCES EL SISTEMA lo indicará de
  forma explícita y usará un orden estable documentado.
- **RF-14:** MIENTRAS no existan prácticas elegibles, EL SISTEMA devolverá ceros, listas
  vacías y `frequentScenario: null`, sin porcentajes inventados.
- **RF-15:** EL SISTEMA incluirá el período resuelto, la zona horaria aplicada y la
  definición de "práctica elegible" en la respuesta.
- **RF-16:** EL SISTEMA no calculará métricas con datos de otros usuarios ni mezclará
  prácticas eliminadas.
- **RF-17:** EL SISTEMA no presentará las métricas como mejora, progreso ni evaluación de
  la capacidad comunicativa.

## Requisitos no funcionales

- **Rendimiento:** la agregación se resolverá en base de datos; no se cargarán todas las
  prácticas en memoria.
- **Consistencia:** las cifras de historial y estadísticas comparten la misma definición
  de práctica elegible.
- **Zona horaria:** se usará `timeZone` del perfil, validada como IANA; el cálculo de días
  debe tolerar cambios de horario.
- **Privacidad:** solo se agregan datos del solicitante; sin identificadores de terceros.
- **Límites:** rango máximo de consulta y tamaño de página acotados.
- **Pruebas:** resultados verificados contra datos de prueba controlados.

## Casos límite

- Período sin prácticas.
- Rango que cruza un cambio de horario (DST).
- Rango mayor al máximo permitido.
- `from` igual o posterior a `to`.
- Zona horaria inválida en la consulta.
- Prácticas finalizadas sin mensajes `USER`.
- Prácticas en `CLOSING` al momento de consultar.
- Práctica con feedback `FAILED` o `INSUFFICIENT`.
- Práctica con respaldo del simulador en modo `GEMINI` (cuenta como su proveedor declarado).
- Empate entre escenarios.
- Historial con más resultados que el tamaño de página.
- Práctica eliminada durante una consulta.

## Fuera de alcance

- Interfaz de dashboard o gráficas.
- Exportación de datos.
- Comparaciones entre usuarios, escenarios o modelos.
- Tendencias, predicciones o recomendaciones automáticas.
- Retención histórica más allá de los datos vigentes.
- Correo y cuenta (etapa 5).

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- Historial y estadísticas coinciden con un conjunto de datos de prueba conocido.
- Las métricas respetan zona horaria, eliminaciones y separación por proveedor.
- Una consulta con historial grande no carga todas las prácticas en memoria.
- La respuesta documenta período, zona horaria y definición de práctica elegible.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Período de estadísticas | Predeterminado de 30 días; máximo de 366 |
| Actividad diaria | Solo días con actividad, sin rellenar ceros |
| Empate de escenario | `frequentScenarioTie: true` con orden alfabético estable |
| Proveedor | Obligatorio y explícito; nunca se mezclan modos |
| Zona horaria | La del perfil; el cliente no puede cambiarla por consulta |

## Dudas abiertas

- Ninguna pendiente de decisión del responsable.
