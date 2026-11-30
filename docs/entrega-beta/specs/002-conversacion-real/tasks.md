# Tareas — Spec 002: Conversación real con Gemini

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada. Las migraciones de todas las etapas
se aplican a Supabase al integrar en `main`.

**Estado:** aprobadas el 29 de noviembre de 2026.

---

- [x] **T1. Constantes de conversación y transporte inyectable.**
      Añadir `PROMPT_HISTORY_LIMIT = 20` y `MAX_REPLY_CHARS = 2000` a
      `src/config/limits.ts`; `GeminiProvider` recibe clave, modelo, timeout y un
      transporte opcional para pruebas.
      (RF: RF-2, RF-4, RF-17)
      **Hecho cuando:** typecheck y pruebas existentes pasan y ninguna prueba hace
      solicitudes de red.

- [x] **T2. Esquema y migración de procedencia.**
      Añadir `provider`, `providerModel` y `fallbackReason` a `ReplyOperation`, y
      `fallbackMode`/`fallbackAt` a `PracticeSession`; generar la migración.
      (RF: RF-7, RF-8, RF-10)
      **Hecho cuando:** `prisma validate` y la migración aplican en la base de pruebas,
      y las operaciones históricas quedan con valores nulos.

- [x] **T3. Construcción del prompt.**
      Crear `src/conversation/prompt.ts`: instrucción de sistema, contexto permitido,
      ventana de 20 mensajes y turno actual, sin correo, nombre ni identificadores.
      (RF: RF-1, RF-2, RF-3)
      **Hecho cuando:** las pruebas verifican ventana, orden y ausencia de datos
      personales.

- [x] **T4. Adaptador REST con timeout y clasificación de errores.**
      Crear `src/conversation/gemini.ts` con `fetch` inyectable, `AbortSignal`,
      normalización de la respuesta y motivos `QUOTA`, `RATE_LIMIT`, `TIMEOUT`,
      `EMPTY`, `BLOCKED`, `ERROR`. El bloqueo de seguridad se propaga como fallo, no
      como respuesta de respaldo.
      (RF: RF-1, RF-4, RF-16, RF-18, RF-19)
      **Hecho cuando:** las pruebas con transporte falso cubren 200, 429 de cuota, 429
      por minuto, 403, 5xx, aborto y respuesta vacía; el 403 produce `BLOCKED`.

- [x] **T5. Validación del texto generado.**
      Rechazar respuestas vacías, con solo espacios o que excedan 2 000 puntos Unicode,
      y neutralizar marcado HTML antes de persistir. Estos casos usan respaldo; el
      bloqueo del proveedor no.
      (RF: RF-3, RF-4, RF-19)
      **Hecho cuando:** las pruebas verifican los tres rechazos, la salida en texto
      plano y que `BLOCKED` no produce respuesta simulada.

- [x] **T6. Activar el proveedor real en el arranque.**
      `select.ts` devuelve `GeminiProvider` cuando el proveedor es `GEMINI`, usando
      clave, modelo y timeout de la configuración; retirar el fallo de "no
      implementado" y conservar el error si falta configuración.
      (RF: RF-1, RF-17)
      **Hecho cuando:** el arranque en modo real construye el proveedor sin hacer
      solicitudes, y el modo simulado sigue arrancando sin clave.

- [x] **T7. Historial y respaldo en `processReply`.**
      Enviar la ventana de turnos, aplicar respaldo ante fallos técnicos (red, cuota,
      límite por minuto, timeout, respuesta vacía), guardar procedencia y motivo, y
      activar `fallbackMode` tras tres respaldos consecutivos. El bloqueo de seguridad
      deja la operación `FAILED` con `BLOCKED`, sin simulador. La pausa no invalida una
      respuesta válida en curso.
      (RF: RF-5 a RF-10, RF-13, RF-14, RF-16, RF-19, RF-20)
      **Hecho cuando:** las pruebas de integración verifican respuesta real con
      proveedor falso, respaldo marcado, regla de tres consecutivos, reintento tras un
      fallo aislado, `BLOCKED` sin respaldo y respuesta conservada al pausar.

- [x] **T8. Exponer el origen en el contrato.**
      Incluir `provider` y `fallbackReason` en la operación devuelta, `fallbackMode` en
      la práctica y el origen en los mensajes ASSISTANT.
      (RF: RF-7, RF-8, RF-10)
      **Hecho cuando:** las pruebas REST verifican los campos y que el cliente puede
      distinguir respuestas reales de respaldo.

- [x] **T9. Documentación del contrato.**
      Actualizar `docs/api.md`, `src/conversation/README.md`, `src/practices/README.md`
      y `docs/registro-desarrollo.md` con el comportamiento real, límites y motivos de
      respaldo.
      (RF: RF-7, RF-18)
      **Hecho cuando:** la documentación coincide con el contrato probado y no incluye
      claves ni conversaciones.

- [x] **T10. Verificación de la etapa.**
      Ejecutar typecheck, pruebas, build y `prisma validate`; comprobar los límites de
      turnos, pausa, cierre y borrado con proveedor real simulado en pruebas.
      (RF: RF-11, RF-12, RF-15, RF-20)
      **Hecho cuando:** la suite queda en verde y cada RF tiene al menos una prueba
      asociada.

- [x] **T11. Prueba manual con Gemini.**
      Con autorización explícita, ejecutar un turno real contra `gemini-3.5-flash-lite`
      y registrar fecha, modelo y resultado sin credenciales ni contenido íntegro.
      (RF: RF-1, RF-16)
      **Hecho cuando:** existe evidencia de una respuesta real y del consumo observado
      en AI Studio.
      *Completada el 29 de noviembre de 2026:* con una clave de un proyecto con nivel
      gratuito se obtuvo respuesta real de `gemini-3.5-flash-lite`. Recorrido local
      sobre la base de pruebas: práctica creada y un envío, ambas operaciones `READY`
      con `provider: GEMINI` y sin respaldo, en ~1.5 s por turno. Consumo aproximado:
      5 solicitudes. La prueba detectó y corrigió que un escenario iniciado por el
      personaje enviaba contenido vacío y caía al simulador con `EMPTY`.
