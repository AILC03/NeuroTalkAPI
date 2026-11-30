# conversation — proveedor conversacional

`provider.ts` define `ConversationProvider.generate(input)` y `SimulatedProvider`. La entrada incluye snapshot, contexto permitido, dificultad, turno USER y texto de origen. La salida es texto del personaje; no genera feedback.

`select.ts` elige el proveedor desde la configuración del servidor. En esta etapa solo devuelve el simulador; si se solicita `GEMINI` sin adaptador, falla el arranque en lugar de degradar en silencio.

El proveedor declara `name` (`SIMULATED` o `GEMINI`) y, en modo real, `model`; `practices` persiste ambos al crear la práctica.

## Simulador actual

- Sin SDK, clave ni llamadas externas; costo de IA cero.
- Iniciador por escenario; presenta contexto y usa preguntas del guion.
- EASY orienta paso a paso, MEDIUM sigue un intercambio natural y HARD solicita ejemplos específicos con respeto.
- Rama determinista para entradas como "no sé", "no entiendo" o "ayuda"; no se afirma comprensión semántica.
- Recorre preguntas base y luego otras perspectivas hasta el límite de participación administrado por `practices`.

Persistencia, límites, orden, reintentos y arrendamientos son responsabilidad de `practices`, no del proveedor. La generación ocurre fuera de transacciones. Los tests inyectan proveedores con fallos/esperas para verificar condiciones de carrera sin consumo externo.

El adaptador de Gemini (etapa 2) debe usar timeout efectivo menor que `REPLY_LEASE_MS` (150 s), manejar cuota agotada y errores sin filtrar detalles del proveedor, y no cambiar el proveedor de una práctica ya iniciada. OpenAI no se utiliza en la Beta. El simulador no demuestra la calidad del modelo real.
