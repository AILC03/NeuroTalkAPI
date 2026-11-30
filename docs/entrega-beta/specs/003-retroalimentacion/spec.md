# Spec 003 — Retroalimentación estructurada

Etapa 3 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de las etapas 1 y 2, ya cerradas.

## Contexto y objetivo

Hoy el cierre de una práctica muestra métricas reales y un aviso de feedback futuro.
La Beta necesita que el usuario reciba observaciones sobre su participación,
generadas a partir de la conversación y con evidencia, sin diagnósticos ni
calificaciones globales.

El objetivo es generar, almacenar y consultar **una** retroalimentación por práctica
finalizada, con estados explícitos, reintento controlado y costo de una sola
solicitud al proveedor por intento.

## Usuarios / actores

- **Usuario de la Beta:** consulta el resultado de su práctica finalizada.
- **Servicio backend:** decide elegibilidad, genera, valida y persiste.
- **Google Gemini:** proveedor que produce la salida estructurada.
- **Profesor:** observa la demostración con datos ficticios; no accede a datos ajenos.

## Historias de usuario

- H1: Como usuario quiero recibir observaciones concretas sobre cómo participé,
  respaldadas por lo que dije.
- H2: Como usuario quiero saber si no hubo participación suficiente en lugar de leer
  comentarios inventados.
- H3: Como usuario quiero poder reintentar si la generación falla, sin perder mi
  práctica ni recibir dos resultados distintos.
- H4: Como responsable quiero que el feedback no cueste más de una solicitud por
  práctica y que nunca emita diagnósticos.

## Requisitos funcionales (criterios de aceptación en EARS)

### Elegibilidad

- **RF-1:** EL SISTEMA generará feedback automáticamente cuando una práctica propia
  pase a estado `COMPLETED`, sin requerir una acción adicional del usuario.
- **RF-2:** SI la práctica tiene menos de tres mensajes `USER`, ENTONCES EL SISTEMA
  quedará en estado `INSUFFICIENT` sin llamar al proveedor.- **RF-3:** SI la práctica se creó con proveedor `SIMULATED`, ENTONCES EL SISTEMA
  mantendrá `NOT_AVAILABLE` y no generará feedback real.
- **RF-4:** EL SISTEMA permitirá el feedback en una práctica que usó respaldo del
  simulador, registrando esa condición en el resultado, siempre que existan al menos
  tres mensajes `USER`.
- **RF-5:** EL SISTEMA rechazará con 404 una práctica ajena, inexistente o eliminada,
  sin revelar su existencia.

### Generación

- **RF-6:** CUANDO la práctica alcance `COMPLETED` y sea elegible, EL SISTEMA enviará
  al proveedor el objetivo del escenario, la dificultad y los mensajes `USER` junto con
  las respuestas necesarias para dar contexto.
- **RF-7:** EL SISTEMA no enviará correo, nombre, zona horaria ni identificadores del
  usuario al proveedor.
- **RF-8:** EL SISTEMA exigirá una salida estructurada con resumen, fortalezas,
  aspectos por practicar y una recomendación concreta.
- **RF-9:** EL SISTEMA rechazará una salida vacía, fuera de formato, con campos
  faltantes o con más de tres elementos por lista.
- **RF-10:** EL SISTEMA exigirá que cada fortaleza y cada aspecto por practicar citen
  al menos una evidencia textual breve de la participación del usuario.
- **RF-11:** EL SISTEMA no producirá diagnósticos, etiquetas clínicas, puntuaciones
  globales ni comparaciones con otros usuarios.
- **RF-12:** CUANDO la generación sea válida, EL SISTEMA la persistirá con modelo,
  versión de prompt y versión de rúbrica, y la marcará `READY`.

### Estados y reintentos

- **RF-13:** EL SISTEMA expondrá los estados `NOT_REQUESTED`, `NOT_AVAILABLE`,
  `PENDING`, `PROCESSING`, `READY`, `FAILED` e `INSUFFICIENT`, y no confundirá el cierre
  de la práctica con la disponibilidad del feedback.
- **RF-14:** CUANDO la práctica ya tenga un resultado `READY`, EL SISTEMA no volverá a
  llamar al proveedor ni aceptará regenerarlo.
- **RF-15:** CUANDO dos solicitudes concurrentes lleguen para la misma práctica, EL
  SISTEMA generará como máximo un resultado mediante reserva y arrendamiento.
- **RF-23:** CUANDO la práctica se cierre con una respuesta pendiente, EL SISTEMA
  iniciará el feedback solo después de alcanzar `COMPLETED`, sin bloquear el cierre.
- **RF-24:** EL SISTEMA expondrá el estado del feedback en el detalle y en el
  resultado, para que el cliente consulte hasta `READY` sin bloquear la pantalla.
- **RF-16:** SI la generación falla por error técnico, timeout, cuota agotada o salida
  inválida, ENTONCES EL SISTEMA quedará en `FAILED` con un motivo normalizado y
  permitirá reintento explícito.
- **RF-17:** SI el proveedor bloquea el contenido, ENTONCES EL SISTEMA quedará en
  `FAILED` con motivo `BLOCKED` y no sustituirá el resultado por texto simulado.
- **RF-18:** CUANDO se reintente, EL SISTEMA reutilizará la misma práctica y no creará
  una segunda retroalimentación visible.
- **RF-19:** SI el arrendamiento vence, ENTONCES EL SISTEMA marcará el intento como
  fallido y permitirá un nuevo intento sin duplicar resultados.

### Consulta

- **RF-20:** CUANDO se consulte el resultado de una práctica finalizada, EL SISTEMA
  devolverá las métricas reales, el estado del feedback y el resultado cuando exista.
- **RF-21:** MIENTRAS el feedback no esté disponible, EL SISTEMA devolverá un aviso
  explícito y nunca observaciones de ejemplo.
- **RF-22:** EL SISTEMA eliminará el feedback junto con su práctica y lo excluirá de
  consultas posteriores.

## Requisitos no funcionales

- **Costo:** una solicitud al proveedor por intento; ninguna prueba automatizada
  consume cuota.
- **Privacidad:** solo se envía la conversación necesaria; se informa que el texto se
  procesa en Google.
- **Trazabilidad:** modelo, versión de prompt, versión de rúbrica y motivo de fallo
  quedan persistidos.
- **Resiliencia:** un fallo de feedback no altera el cierre ni los mensajes.
- **Idioma:** salida en español y en texto plano.
- **Tiempo:** timeout de 120 s, menor que el arrendamiento de la operación.
- **Sin reescritura:** un resultado `READY` no se regenera ni se edita.

## Casos límite

- Práctica finalizada sin mensajes del usuario.
- Práctica finalizada por límite de 30 mensajes.
- Práctica cerrada con una respuesta pendiente: el feedback espera a `COMPLETED`.
- Práctica con respaldo del simulador en varios turnos.
- Cuota diaria agotada durante la generación automática.
- Respuesta del modelo con JSON válido pero sin evidencia verificable.
- Respuesta con más de tres fortalezas o aspectos.
- Reintento simultáneo desde dos pestañas.
- Borrado de la práctica mientras se genera el feedback.
- Práctica eliminada consultada después de un reintento.

## Fuera de alcance

- Puntuaciones, niveles, comparaciones entre usuarios o escenarios.
- Historial avanzado y estadísticas (etapa 4).
- Correo y recuperación de cuenta (etapa 5).
- Edición manual del feedback o regeneración de un resultado ya listo.
- Cambios de interfaz.

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- Una práctica real de la etapa 2 genera feedback válido, con evidencia verificada y sin
  diagnósticos, en una sola solicitud y sin acción del usuario.
- Repetición, concurrencia y reintento no producen dos resultados visibles.
- Una práctica con menos de tres mensajes `USER` queda `INSUFFICIENT` sin costo.
- El cierre no se bloquea mientras el feedback está `PENDING`.
- Una prueba manual real registra modelo, duración y consumo observado.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Momento de generación | Automático al pasar la práctica a `COMPLETED` |
| Evidencia | Campo aparte por observación, verificable contra los mensajes del usuario |
| Prácticas con respaldo | Se permite feedback, registrando que parte de la conversación fue simulada |
| Costo por práctica | Una solicitud al proveedor, además de las respuestas del chat |
| Regeneración | Prohibida: un resultado `READY` no se reescribe |

## Dudas abiertas

- Ninguna pendiente de decisión del responsable.

## Impacto del feedback automático

- Cada práctica finalizada con al menos tres mensajes `USER` consume **una solicitud**
  del nivel gratuito aunque el usuario no abra el resultado.
- Con 500 solicitudes diarias y prácticas de 30 turnos, el límite práctico sigue siendo
  de unas 16 prácticas completas al día.
- El cierre no espera al proveedor: la práctica queda `COMPLETED` y el feedback avanza
  en `PENDING`/`PROCESSING`.
- Si la generación falla, el resultado muestra `FAILED` y permite reintento; la
  práctica permanece cerrada.

