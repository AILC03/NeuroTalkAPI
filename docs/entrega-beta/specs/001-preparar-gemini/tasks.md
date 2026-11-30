# Tareas — Spec 001: Preparar Gemini sin costo

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada. `main` permanece como rama de
producción hasta terminar la Beta.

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

- [ ] **T2. Esquema y migración del proveedor.**
      Añadir `GEMINI` a `ConversationProvider` y `providerModel String? @db.VarChar(120)`
      a `PracticeSession`; generar la migración sin usar el valor nuevo en la misma
      transacción.
      (RF: RF-1, RF-6, RF-7)
      **Hecho cuando:** `npm run db:validate` pasa, la migración se aplica en la base
      de pruebas y una práctica existente conserva `SIMULATED` con `providerModel` nulo.

- [ ] **T3. Validación de configuración del modo real.**
      Añadir `GEMINI_API_KEY`, `GEMINI_MODEL` y `GEMINI_TIMEOUT_MS` (predeterminado
      120 000, rango 5 000–120 000) y exigirlas juntas solo cuando
      `CONVERSATION_PROVIDER=GEMINI`; rechazar timeout ≥ arrendamiento y proveedor no
      admitido.
      (RF: RF-1, RF-2, RF-3, RF-4, RF-5, RF-12)
      **Hecho cuando:** las pruebas de tabla de `parseEnv` cubren cada caso y los
      mensajes nombran la variable sin imprimir valores.

- [ ] **T4. Health con proveedor activo.**
      Sustituir el `mode: "SIMULATED"` fijo por el proveedor realmente configurado.
      (RF: RF-8)
      **Hecho cuando:** health devuelve `SIMULATED` por defecto y `GEMINI` cuando la
      configuración completa lo solicita, sin exponer clave ni modelo completo.

- [ ] **T5. Composición del proveedor en el arranque.**
      Seleccionar el proveedor desde la configuración en `server.ts`; si se pide
      `GEMINI` sin implementación disponible, abortar con mensaje claro en lugar de
      degradar a simulador.
      (RF: RF-2, RF-3, RF-5)
      **Hecho cuando:** el arranque simulado funciona sin clave y el arranque con
      `GEMINI` sin implementación termina con código distinto de cero y mensaje
      explícito.

- [ ] **T6. Persistencia de proveedor y modelo.**
      Guardar `provider` y `providerModel` al crear la práctica y devolver el proveedor
      en el detalle, sin cambiar el comportamiento de las prácticas antiguas.
      (RF: RF-6, RF-8)
      **Hecho cuando:** la prueba de integración crea una práctica simulada y verifica
      `provider: "SIMULATED"` y `providerModel` nulo.

- [ ] **T7. Documentación y plantilla de entorno.**
      Documentar las variables nuevas en `.env.example` sin valores reales y actualizar
      `src/config/README.md`, `src/conversation/README.md` y `src/practices/README.md`.
      (RF: RF-2, RF-9)
      **Hecho cuando:** la documentación describe el modo real como no implementado
      todavía y no contiene claves ni valores reales.

- [ ] **T8. Cierre de la etapa.**
      Ejecutar typecheck, pruebas, build y `prisma validate`; aplicar la migración a
      desarrollo y a Supabase con la conexión de sesión; registrar en
      `docs/entrega-beta/pendientes-beta.md` la cuota gratuita observada en AI Studio
      con fecha.
      (RF: RF-7, RF-11)
      **Hecho cuando:** todas las verificaciones se ejecutan realmente, la migración
      está aplicada en ambos entornos y la cuota queda anotada sin credenciales.
