# ADR-005 — Estados, operaciones persistidas e idempotencia

**Estado:** límites/pausa/reanudación aprobados; implementación propuesta.

## Contexto

Hasta cinco conversaciones pendientes, desconexiones, recargas, pausa a 15 minutos y límites de 30 mensajes. Render puede reiniciar o suspender un proceso. Los reintentos no deben duplicar mensajes.

## Decisión

Persistir prácticas con estados ACTIVE/PAUSED/CLOSING/COMPLETED, feedback independiente, intervalos de actividad y operaciones de respuesta. CLOSING es un detalle técnico que continúa ocupando cupo hasta finalizar.

Claves de idempotencia y secuencias únicas. Bloqueo de usuario para cupo y de práctica para aceptación de mensajes/transiciones. Llamadas externas fuera de transacciones. Una operación pendiente por práctica; arrendamiento e identificador de intento para recuperar trabajo y descartar respuestas tardías. El cliente consulta resultados mediante polling en el Avance 2.

## Alternativas

- Guardar todo al cerrar: pierde conversaciones al desconectarse; descartado.
- Timers y tareas solo en memoria: no sobreviven reinicio y no sirven como fuente de verdad.
- WebSockets/colas externas desde el primer avance: complejidad operativa adicional; posponer hasta que exista necesidad medida.
- Transacción abierta durante API LLM: retiene bloqueos/conexiones; descartado.

## Consecuencias

Más entidades que el modelo preliminar, pero fallos recuperables y límites comprobables. Necesita restricciones SQL y pruebas concurrentes; no basta validar JSON. No se garantiza ejecución/cobro exactamente una vez en un proveedor externo; un timeout ambiguo exige tratamiento explícito. Política de tiempo activo en arquitectura es medible y no equivale a tiempo cognitivo.
