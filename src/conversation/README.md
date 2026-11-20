# conversation — proveedor conversacional

`provider.ts` define `ConversationProvider.generate(input)` y `SimulatedProvider`. La entrada incluye snapshot, contexto permitido, dificultad, turno USER y texto de origen. La salida es texto del personaje; no genera feedback.

## Simulador actual

- Sin SDK, clave ni llamadas a OpenAI; costo de IA cero.
- Iniciador por escenario; presenta contexto y usa preguntas del guion.
- EASY orienta paso a paso, MEDIUM sigue un intercambio natural y HARD solicita ejemplos específicos con respeto.
- Rama determinista para entradas como "no sé", "no entiendo" o "ayuda"; no se afirma comprensión semántica.
- Recorre preguntas base y luego otras perspectivas hasta el límite de participación administrado por `practices`.

Persistencia, límites, orden, reintentos y arrendamientos son responsabilidad de `practices`, no del proveedor. La generación ocurre fuera de transacciones. Los tests inyectan proveedores con fallos/esperas para verificar condiciones de carrera sin consumo externo.

Un futuro adaptador OpenAI necesita autorización de presupuesto, timeout efectivo menor al arrendamiento, límites de tokens, privacidad y evaluación de prompts. No añadir fallback silencioso ni cambiar el proveedor de una práctica ya iniciada. El simulador no demuestra calidad del futuro modelo real.
