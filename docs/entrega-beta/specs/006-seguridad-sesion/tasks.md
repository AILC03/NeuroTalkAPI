# Tareas — Spec 006: Seguridad, sesión y privacidad

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada.

**Estado:** aprobadas el 29 de noviembre de 2026.

---

- [ ] **T1. Confianza de proxy explícita.**
      Añadir `TRUST_PROXY` (por defecto `false`) y aplicarlo en `app.ts`; documentar en
      `config/README.md`.
      (RF: RF-6, RF-7, RF-8)
      **Hecho cuando:** las pruebas confirman que por defecto no se confía en
      `X-Forwarded-For` y que la variable lo habilita solo cuando se pide.

- [ ] **T2. Consentimientos en el registro y el perfil.**
      Crear `src/auth/consents.ts`; exigir `acceptances` explícitas en el registro,
      guardar tres filas con la versión vigente y exponerlas en `GET /users/me`.
      (RF: RF-12, RF-13)
      **Hecho cuando:** el registro sin aceptación devuelve 400 y el perfil lista tipo,
      versión y fechas sin identificadores internos.

- [ ] **T3. Revocación y bloqueo de prácticas reales.**
      Implementar `DELETE /users/me/consents/AI_PROCESSING` y rechazar prácticas con
      proveedor real sin consentimiento vigente, dejando intacto el modo simulado.
      (RF: RF-14, RF-15)
      **Hecho cuando:** tras revocar, una práctica real devuelve 403 y una simulada se
      crea con normalidad; las prácticas anteriores no cambian.

- [ ] **T4. Purga oportunista de credenciales.**
      Crear `src/auth/cleanup.ts` y llamarla sin bloquear en registro, login y refresh;
      eliminar sesiones y tokens vencidos o revocados hace más de siete días.
      (RF: RF-9, RF-10, RF-11)
      **Hecho cuando:** los registros antiguos desaparecen, los recientes se conservan y
      un fallo de purga no altera la respuesta.

- [ ] **T5. Corrección de dependencias.**
      Añadir `overrides` para `body-parser` 2.4.0 y `fast-uri` 3.1.9; ejecutar auditoría,
      pruebas y build.
      (RF: RF-16)
      **Hecho cuando:** `npm audit` deja de reportar esas dos alertas y la suite sigue en
      verde.

- [ ] **T6. Documento de sesión web y riesgos aceptados.**
      Crear `docs/sesion-web.md` con la responsabilidad del servidor y del cliente, y
      documentar en `docs/seguridad-privacidad.md` las alertas de Prisma y `effect`.
      (RF: RF-2, RF-5, RF-17, RF-18)
      **Hecho cuando:** ambos documentos describen el comportamiento real y no incluyen
      secretos ni valores de configuración sensibles.

- [ ] **T7. Verificación de la etapa.**
      Ejecutar typecheck, pruebas, build, `prisma validate` y auditoría; revisar que
      errores y logs no expongan SQL, proveedores ni credenciales.
      (RF: RF-18, RF-19)
      **Hecho cuando:** la suite queda en verde, la auditoría queda registrada y la
      revisión de errores se anota en el registro de desarrollo.
