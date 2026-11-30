# Tareas — Spec 003: Retroalimentación estructurada

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada. Las migraciones de todas las etapas
se aplican a Supabase al integrar en `main`.

**Estado:** aprobadas el 29 de noviembre de 2026. Generación manual.

---

- [x] **T1. Cliente Gemini compartido.**
      Extraer `src/conversation/geminiClient.ts` con la llamada REST, el timeout y la
      clasificación de errores; `GeminiProvider` lo reutiliza sin cambiar su
      comportamiento.
      (RF: RF-16, RF-17)
      **Hecho cuando:** las pruebas del adaptador de chat siguen en verde y no existe
      código de `fetch` duplicado.

- [x] **T2. Esquema y migración del feedback.**
      Cambiar `strengths` y `practiceAreas` a `Json` con `{ text, evidence }`, añadir
      `fallbackUsed` y generar la migración; la tabla `Feedback` está vacía.
      (RF: RF-4, RF-10, RF-12)
      **Hecho cuando:** `prisma validate` pasa, la migración aplica en la base de
      pruebas y el esquema conserva `sessionId` único.

- [x] **T3. Rúbrica y prompt de feedback.**
      Crear `src/feedback/rubric.ts` con la versión `beta-1` y sus cuatro criterios, y
      `src/feedback/prompt.ts` con instrucción, contexto, conversación completa
      (máximo 60 mensajes) y esquema de salida.
      (RF: RF-6, RF-7, RF-8, RF-11)
      **Hecho cuando:** las pruebas verifican que no se envía identidad, que se
      respeta el límite de mensajes y que la rúbrica viaja con su versión.

- [x] **T4. Validación de la salida.**
      Crear `src/feedback/validation.ts`: esquema estricto, límites de longitud, máximo
      tres elementos por lista, evidencia verificada como subcadena de un mensaje
      `USER` y rechazo de términos de diagnóstico o calificación global.
      (RF: RF-9, RF-10, RF-11)
      **Hecho cuando:** las pruebas cubren JSON inválido, campos faltantes, listas
      largas, cita inventada y texto con diagnóstico.

- [x] **T5. Adaptador de feedback con salida JSON.**
      Crear `src/feedback/gemini.ts` con `responseMimeType` y `responseSchema`,
      reutilizando el cliente compartido; mapear respuestas inválidas a
      `INVALID_OUTPUT` y los bloqueos a `BLOCKED`.
      (RF: RF-8, RF-16, RF-17)
      **Hecho cuando:** las pruebas con transporte falso cubren JSON válido, JSON con
      campos extra, respuesta vacía, 429, 403 y timeout.

- [x] **T6. Servicio de feedback y estados.**
      Crear `src/feedback/service.ts`: elegibilidad (propia, `COMPLETED`, `GEMINI`, tres
      mensajes `USER`), `INSUFFICIENT` sin proveedor, reserva con `attemptId` y
      arrendamiento, generación fuera de transacción, persistencia y reintento sin
      duplicar.
      (RF: RF-1 a RF-5, RF-12 a RF-19, RF-22)
      **Hecho cuando:** las pruebas de integración verifican `INSUFFICIENT`, `READY`,
      repetición sin nueva llamada, concurrencia con un solo resultado, reintento tras
      fallo, `BLOCKED` sin respaldo, `fallbackUsed` y borrado en cascada.

- [x] **T7. Rutas y contrato del feedback.**
      Implementar `POST /practices/:id/feedback` y `POST /practices/:id/feedback/retry`,
      e incluir el feedback y su estado en `GET /practices/:id/result`.
      (RF: RF-14, RF-20, RF-21, RF-23, RF-24)
      **Hecho cuando:** las pruebas REST verifican 202 al reservar, 200 con resultado
      existente, 409 en práctica no finalizada o simulada, 404 ajeno y el aviso cuando
      no hay feedback.

- [x] **T8. Composición y documentación.**
      Construir el servicio en `server.ts` según el proveedor configurado, actualizar
      `docs/api.md`, `docs/modelo-de-datos.md`, `src/feedback/README.md`,
      `src/practices/README.md` y `docs/registro-desarrollo.md`.
      (RF: RF-13, RF-20)
      **Hecho cuando:** la documentación coincide con el contrato probado y describe la
      rúbrica, los motivos de fallo y el costo por solicitud.

- [x] **T9. Verificación y prueba manual.**
      Ejecutar typecheck, pruebas, build y `prisma validate`; con autorización, generar
      un feedback real sobre una práctica de prueba y registrar modelo, duración y
      consumo.
      (RF: RF-12, RF-20)
      **Hecho cuando:** la suite queda en verde, la prueba real produce evidencia
      verificable y el consumo queda anotado sin credenciales.
      *Completada el 29 de noviembre de 2026:* feedback real `READY` en 1.3 s con
      `gemini-3.5-flash-lite`, dos fortalezas y un aspecto por practicar, evidencia
      verificada y versiones `beta-1`/`feedback-1`. Consumo: 4 solicitudes (3 respuestas
      y 1 feedback).
