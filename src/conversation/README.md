# conversation — proveedor conversacional

`provider.ts` define `ConversationProvider.generate(input)`, `SimulatedProvider` y los errores normalizados (`ProviderError`) con motivos cerrados. La entrada incluye snapshot, contexto permitido, dificultad, turno USER, texto de origen y los turnos recientes.

`select.ts` elige el proveedor desde la configuración del servidor: `SIMULATED` por defecto o `GEMINI` cuando clave, modelo y timeout están configurados. El cliente nunca decide el proveedor.

El proveedor declara `name` (`SIMULATED` o `GEMINI`) y, en modo real, `model`; `practices` persiste ambos por respuesta.

## Adaptador de Gemini

- `gemini.ts`: llamada REST a `models/{model}:generateContent` con `fetch` inyectable, `AbortSignal.timeout` y clave en el encabezado `x-goog-api-key`.
- `prompt.ts`: instrucción de sistema con personaje, objetivo y dificultad; ventana de 20 turnos que empieza en el usuario; sin correo, nombre ni identificadores.
- `reply.ts`: sanea el texto (elimina `script`/`style`, etiquetas y caracteres de control) y rechaza respuestas vacías o mayores a 2 000 puntos Unicode.
- Errores clasificados: `QUOTA`, `RATE_LIMIT`, `TIMEOUT`, `EMPTY`, `BLOCKED`, `ERROR`. Nunca se propaga el mensaje del proveedor ni la clave.

La política de respaldo vive en `practices`, no aquí: el adaptador falla y el servicio decide. Un bloqueo de seguridad no se sustituye por el simulador.

## Simulador

- Sin SDK, clave ni llamadas externas; costo de IA cero.
- Iniciador por escenario; presenta contexto y usa preguntas del guion.
- EASY orienta paso a paso, MEDIUM sigue un intercambio natural y HARD solicita ejemplos específicos con respeto.
- Rama determinista para entradas como "no sé", "no entiendo" o "ayuda"; no se afirma comprensión semántica.
- Recorre preguntas base y luego otras perspectivas hasta el límite de participación administrado por `practices`.

Persistencia, límites, orden, reintentos y arrendamientos son responsabilidad de `practices`. La generación ocurre fuera de transacciones. Los tests inyectan transportes y proveedores con fallos/esperas; ninguna prueba automatizada llama a Gemini ni consume cuota.

El modelo fijado para la Beta es `gemini-3.5-flash-lite` (15 RPM, 250 000 TPM, 500 RPD). OpenAI no se utiliza.
