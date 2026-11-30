# feedback — retroalimentación estructurada

## Archivos

- `rubric.ts`: rúbrica `beta-1` con cuatro criterios observables (claridad, cortesía, escucha y objetivo). Cambiarla exige subir la versión.
- `prompt.ts`: instrucción del evaluador, transcripción limitada a 60 mensajes y esquema JSON de salida.
- `validation.ts`: esquema estricto, límites de longitud, máximo tres observaciones por lista, evidencia literal verificada y rechazo de diagnósticos o puntuaciones.
- `gemini.ts`: `FeedbackProvider` con `responseMimeType: application/json` sobre el cliente compartido de Gemini.
- `service.ts`: elegibilidad, reserva con arrendamiento, generación fuera de transacción, persistencia y reintento.
- `routes.ts`: `POST /practices/:id/feedback` y `POST /practices/:id/feedback/retry`.

## Reglas

- Solo prácticas propias en `COMPLETED`. Una práctica activa devuelve 409; una ajena, 404.
- Prácticas con proveedor `SIMULATED` quedan `NOT_AVAILABLE`: no se inventa retroalimentación.
- Menos de tres mensajes `USER` deja `INSUFFICIENT` sin llamar al proveedor.
- La generación es manual: una solicitud al proveedor por intento. Repetir con resultado `READY` no vuelve a llamar.
- Un intento fallido se reintenta con `feedback/retry`; nunca se crea un segundo resultado visible (`sessionId` es único).
- Bloqueo del proveedor y salida inválida terminan en `FAILED` (`BLOCKED`, `INVALID_OUTPUT`), sin texto simulado.
- Cada fortaleza y cada aspecto por practicar cita una frase literal del usuario; si la cita no existe, se rechaza la salida completa.
- La práctica conserva su condición de respaldo en `fallbackUsed`, sin alterar el cierre.

## Estados

`NOT_REQUESTED`, `NOT_AVAILABLE`, `PENDING`, `PROCESSING`, `READY`, `FAILED`,
`INSUFFICIENT`. `GET /practices/:id/result` devuelve el resultado cuando existe y un
aviso explícito cuando no.

## Costo y pruebas

Una solicitud al nivel gratuito de Gemini por intento. Las pruebas usan un
`FeedbackProvider` falso: ninguna llama al proveedor ni consume cuota. La cobertura de
integración está en `tests/feedback.test.ts` y la validación en
`tests/feedback-validation.test.ts`.
