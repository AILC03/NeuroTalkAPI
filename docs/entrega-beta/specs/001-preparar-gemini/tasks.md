# Tareas — Spec 001: Preparar Gemini sin costo

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada. `main` permanece como rama de
producción hasta terminar la Beta; las migraciones de todas las etapas se aplican a
Supabase al integrar en `main`.

**Decisión aplicada:** `GEMINI_TIMEOUT_MS` queda configurable por entorno con valor
predeterminado 120 000 ms, para cumplir RF-2 sin depender de un despliegue de código
para ajustar el timeout.

---

- [x] **T1. Constante única de arrendamiento.**
      Crear `src/config/limits.ts` con `REPLY_LEASE_MS = 150_000` y reexportarlo desde
      `src/practices/state.ts` sin cambiar los imports existentes.
      (RF: RF-12)
      **Hecho cuando:** `npm run typecheck` y `npm test` pasan sin modificar otros
      archivos y solo existe un origen del valor.

- [x] **T2. Esquema y migración del proveedor.**
      Añadir `GEMINI` a `ConversationProvider` y `providerModel String? @db.VarChar(120)`
      a `PracticeSession`; generar la migración sin usar el valor nuevo en la misma
      transacción.
      (RF: RF-1, RF-6, RF-7)
      **Hecho cuando:** `npm run db:validate` pasa, la migración se aplica en la base
      de pruebas y una práctica existente conserva `SIMULATED` con `providerModel` nulo.

- [x] **T3. Validación de configuración del modo real.**
      Añadir `GEMINI_API_KEY`, `GEMINI_MODEL` y `GEMINI_TIMEOUT_MS` (predeterminado
      120 000, rango 5 000–120 000) y exigirlas juntas solo cuando
      `CONVERSATION_PROVIDER=GEMINI`; rechazar timeout ≥ arrendamiento y proveedor no
      admitido.
      (RF: RF-1, RF-2, RF-3, RF-4, RF-5, RF-12)
      **Hecho cuando:** las pruebas de tabla de `parseEnv` cubren cada caso y los
      mensajes nombran la variable sin imprimir valores.

- [x] **T4. Health con proveedor activo.**
      Sustituir el `mode: "SIMULATED"` fijo por el proveedor realmente configurado.
      (RF: RF-8)
      **Hecho cuando:** health devuelve `SIMULATED` por defecto y `GEMINI` cuando la
      configuración completa lo solicita, sin exponer clave ni modelo completo.

- [x] **T5. Composición del proveedor en el arranque.**
      Seleccionar el proveedor desde la configuración en `server.ts`; si se pide
      `GEMINI` sin implementación disponible, abortar con mensaje claro en lugar de
      degradar a simulador.
      (RF: RF-2, RF-3, RF-5)
      **Hecho cuando:** el arranque simulado funciona sin clave y el arranque con
      `GEMINI` sin implementación termina con código distinto de cero y mensaje
      explícito.

- [x] **T6. Persistencia de proveedor y modelo.**
      Guardar `provider` y `providerModel` al crear la práctica y devolver el proveedor
      en el detalle, sin cambiar el comportamiento de las prácticas antiguas.
      (RF: RF-6, RF-8)
      **Hecho cuando:** la prueba de integración crea una práctica simulada y verifica
      `provider: "SIMULATED"` y `providerModel` nulo.

- [x] **T7. Documentación y plantilla de entorno.**
      Documentar las variables nuevas en `.env.example` sin valores reales y actualizar
      `src/config/README.md`, `src/conversation/README.md` y `src/practices/README.md`.
      (RF: RF-2, RF-9)
      **Hecho cuando:** la documentación describe el modo real como no implementado
      todavía y no contiene claves ni valores reales.

- [x] **T8. Verificación local de la etapa.**
      Ejecutar typecheck, pruebas, build y `prisma validate`, y comprobar el arranque
      simulado y el rechazo del modo real sin adaptador.
      (RF: RF-3, RF-5, RF-12)
      **Hecho cuando:** todas las verificaciones se ejecutan realmente y la suite queda
      en verde sin omisiones.
      *Ejecutado:* typecheck correcto, 40 pruebas aprobadas, build correcto,
      `prisma validate` válido, health `SIMULATED` en arranque real y salida con código
      1 al pedir `GEMINI`.

- [ ] **T9. Registrar la cuota gratuita.**
      Anotar en `docs/entrega-beta/pendientes-beta.md` los límites observados en AI
      Studio para `gemini-3.8-flash` (RPM, TPM y RPD) con fecha, sin credenciales.
      (RF: RF-11)
      **Hecho cuando:** la cuota consta por escrito y la fecha corresponde a la
      consulta real en el panel.
      *Parcial:* se registró la cuota de **Gemini 3.5 Flash Lite** (15 RPM, 250 000
      TPM, 500 RPD) el 29 de noviembre de 2026. Falta confirmar la fila de
      `gemini-3.8-flash` o decidir el cambio de modelo.

- [ ] **T10. Aplicar la migración a Supabase.**
      Ejecutar las migraciones pendientes con la conexión de sesión al integrar la Beta
      en `main`, no antes. Decisión del responsable: las migraciones de la Beta viajan
      con el merge final.
      (RF: RF-7)
      **Hecho cuando:** Supabase lista las migraciones aplicadas y la API desplegada
      responde con el esquema actualizado.
