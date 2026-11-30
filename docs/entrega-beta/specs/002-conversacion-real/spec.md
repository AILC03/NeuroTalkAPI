# Spec 002 — Conversación real con Gemini

Etapa 2 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de la etapa 1, ya cerrada en verificación local.

**Estado:** aprobada el 29 de noviembre de 2026. Correcciones aplicadas respecto al
borrador: el bloqueo por políticas del proveedor no se sustituye por el simulador, y
la pausa no invalida una respuesta válida ya solicitada.

## Contexto y objetivo

La etapa 1 dejó el servidor preparado para Gemini: proveedor `GEMINI` en el
esquema, configuración validada y arranque que falla en lugar de degradar. Pero el
adaptador no existe todavía y ninguna práctica genera respuestas reales.

Esta etapa implementa la conversación con Gemini conservando lo que ya funciona:
persistencia, idempotencia, límites de participación, pausa, reanudación, cierre y
recuperación de operaciones tras un reinicio. Además define qué ocurre cuando el
proveedor falla o agota su cuota, porque la Beta se demuestra con el nivel gratuito.

## Usuarios / actores

- **Usuario de la Beta:** practica una conversación en web con datos ficticios.
- **Profesor:** observa la demostración sin acceso a datos de otros usuarios.
- **Servicio backend:** selecciona el proveedor, construye el contexto, persiste y
  aplica el respaldo.
- **Google Gemini:** proveedor externo con cuota gratuita limitada.

## Historias de usuario

- H1: Como usuario quiero conversar con un personaje que responda según el escenario
  y la dificultad elegidos, no con un guion fijo.
- H2: Como usuario quiero que mis mensajes no se pierdan si el proveedor falla o se
  agota la cuota.
- H3: Como usuario quiero saber cuándo una respuesta no vino del modelo real.
- H4: Como responsable quiero poder demostrar el flujo aunque Gemini no esté
  disponible en ese momento.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Selección de modo | Solo por configuración del servidor; el cliente no elige proveedor |
| Fallo o cuota agotada | Respaldo automático al simulador, siempre identificado y avisado |
| Bloqueo por seguridad | Sin respaldo: la operación falla y el usuario decide reintentar |
| Contexto enviado | Ventana de turnos recientes, no la conversación completa |
| Modelo | `gemini-3.5-flash-lite` (15 RPM, 250 000 TPM, 500 RPD) |
| Timeout | 120 s, menor que el arrendamiento de 150 s |

## Requisitos funcionales (criterios de aceptación en EARS)

### Generación real

- **RF-1:** CUANDO se ejecute una operación de respuesta en una práctica con proveedor
  `GEMINI`, EL SISTEMA solicitará la respuesta al proveedor real con el personaje,
  escenario y dificultad configurados.
- **RF-2:** EL SISTEMA enviará una ventana de los turnos más recientes, el objetivo y
  el contexto permitido, sin incluir correo, nombre ni identificador del usuario.
- **RF-3:** EL SISTEMA tratará la respuesta del modelo como texto no confiable: sin
  HTML ejecutable, comandos ni enlaces convertidos en acciones.
- **RF-4:** SI la respuesta del proveedor excede el máximo permitido o llega vacía,
  ENTONCES EL SISTEMA la rechazará y aplicará la regla de respaldo.
- **RF-5:** CUANDO la respuesta sea válida, EL SISTEMA la persistirá una sola vez, con
  secuencia correcta y sin duplicar la operación.

### Respaldo explícito

- **RF-6:** SI el proveedor falla técnicamente (error de red, límite de solicitudes,
  cuota agotada o timeout), ENTONCES EL SISTEMA generará esa respuesta con el simulador
  y continuará la práctica sin perder el mensaje del usuario.
- **RF-7:** CUANDO se use el respaldo, EL SISTEMA marcará la respuesta como simulada de
  respaldo y expondrá ese dato al cliente; nunca se presentará como generada por
  Gemini.
- **RF-8:** MIENTRAS una práctica acumule tres respuestas consecutivas de respaldo, EL
  SISTEMA usará el simulador para los turnos restantes de esa práctica e informará el
  cambio.
- **RF-9:** CUANDO la práctica inicie una nueva operación después de un respaldo no
  consecutivo, EL SISTEMA volverá a intentar el proveedor real.
- **RF-10:** EL SISTEMA conservará el proveedor declarado por la práctica y registrará
  para cada respuesta si provino del proveedor real o del respaldo.

### Ciclo de vida y concurrencia

- **RF-11:** EL SISTEMA aplicará el timeout configurado y descartará resultados de
  intentos invalidados por reintento, cierre o borrado. La pausa no invalida una
  respuesta válida ya solicitada.
- **RF-12:** SI el proceso se reinicia durante una operación pendiente, ENTONCES EL
  SISTEMA recuperará la operación por su arrendamiento sin duplicar respuestas.
- **RF-13:** CUANDO la práctica esté pausada, EL SISTEMA no iniciará nuevas solicitudes
  al proveedor, pero conservará las respuestas ya generadas.
- **RF-14:** CUANDO la práctica se cierre con una respuesta pendiente, EL SISTEMA
  completará el cierre sin dejar la práctica bloqueada.
- **RF-15:** EL SISTEMA aplicará los límites de participación vigentes (30 mensajes
  USER) antes de solicitar cualquier respuesta al proveedor.

### Operación y control de costo

- **RF-16:** EL SISTEMA respetará la cuota del nivel gratuito: ante un rechazo por
  límite de solicitudes, aplicará el respaldo y no reintentará en bucle.
- **RF-17:** EL SISTEMA no enviará solicitudes al proveedor en modo `SIMULATED` ni en
  pruebas automatizadas sin proveedor falso.
- **RF-18:** EL SISTEMA no registrará la clave, la conversación completa ni los
  encabezados del proveedor en los logs.
- **RF-19:** SI el proveedor bloquea una respuesta por sus políticas de seguridad,
  ENTONCES EL SISTEMA dejará la operación en `FAILED` con motivo `BLOCKED` y permitirá
  reintento explícito, sin sustituirla por una respuesta del simulador.
- **RF-20:** CUANDO una práctica se pause mientras se espera una respuesta válida, EL
  SISTEMA la persistirá y no reactivará el tiempo de práctica.

## Requisitos no funcionales

- **Costo:** cero; solo nivel gratuito, sin facturación ni proveedor de pago.
- **Latencia:** el turno debe resolverse dentro del timeout; el cliente consulta el
  estado de la operación, no espera indefinidamente.
- **Privacidad:** solo se envía lo necesario para la práctica; se informa que el texto
  se procesa en Google.
- **Resiliencia:** ningún fallo del proveedor elimina un mensaje confirmado.
- **Trazabilidad:** cada respuesta identifica su origen y la práctica conserva modelo y
  prompt usado.
- **Sustituibilidad:** el adaptador respeta `ConversationProvider`; el simulador sigue
  disponible sin red ni clave.
- **Pruebas:** el camino real se prueba con dobles de prueba; ninguna prueba
  automatizada consume cuota.

## Casos límite

- Cuota diaria agotada a mitad de práctica.
- Límite por minuto alcanzado con turnos rápidos.
- Respuesta bloqueada por políticas de seguridad del proveedor: falla sin respaldo.
- Respuesta vacía, truncada o demasiado larga: respaldo identificado.
- Timeout del proveedor justo antes del arrendamiento.
- Reinicio del servicio con una operación en `PROCESSING`.
- Pausa mientras se espera respuesta: se conserva sin reactivar el tiempo.
- Cierre o borrado mientras se espera la respuesta: se descarta lo tardío.
- Dos envíos concurrentes desde pestañas distintas.
- Escenario que inicia con mensaje del personaje.
- Práctica creada en modo simulado antes de habilitar el modo real.

## Fuera de alcance

- Retroalimentación con el modelo (etapa 3).
- Streaming de respuestas, herramientas, imágenes o audio.
- Selección de proveedor desde el cliente.
- Historial avanzado, estadísticas y correo.
- Cambios de interfaz; esta spec describe el contrato que consumirá el cliente.

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- Una práctica real completa turnos, conserva orden, no duplica respuestas y sobrevive
  a un reinicio simulado.
- Cada fallo probado aplica respaldo identificable sin perder el mensaje del usuario.
- Ninguna prueba automatizada realiza llamadas reales ni consume cuota.
- El timeout y el arrendamiento siguen siendo coherentes.

## Dudas abiertas

- Ninguna pendiente de decisión del responsable.

**Resuelto el 29 de noviembre de 2026:**

- Modelo fijado en `gemini-3.5-flash-lite`. `gemini-3.8-flash` queda descartado para
  el nivel gratuito: 20 solicitudes diarias no cubren una práctica de 30 turnos.
- La ventana de contexto y el máximo de caracteres por respuesta se fijan en el plan
  como decisiones técnicas, no de producto.
