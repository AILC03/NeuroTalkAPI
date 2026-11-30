# Tareas — Spec 007: Validación y entrega

Ordenadas por dependencia. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con su commit, salvo las que solo ejecutan comandos,
cuyo resultado queda en la evidencia.

**Estado:** aprobadas el 29 de noviembre de 2026.

---

- [x] **T1. Verificación local completa.**
      Ejecutar typecheck, build, `prisma validate`, suite completa con `TEST_DATABASE_URL`
      y auditoría; revisar que `.env` y secretos no estén versionados.
      (RF: RF-1, RF-2, RF-3)
      **Hecho cuando:** todas las pruebas pasan sin omisiones y la auditoría coincide con
      las tres alertas documentadas.

- [x] **T2. Aplicar migraciones a Supabase.**
      Ejecutar `npm run db:migrate` con la conexión de sesión y verificar las seis
      migraciones y la conservación de prácticas existentes.
      (RF: RF-4, RF-5, RF-6)
      **Hecho cuando:** `_prisma_migrations` lista las seis aplicadas y las prácticas
      mantienen su proveedor.
      *Completada el 29 de noviembre de 2026:* siete migraciones aplicadas con la conexión
      de sesión; enum `SIMULATED`/`GEMINI`, columnas nuevas presentes y las dos prácticas
      existentes conservan `SIMULATED`.

- [x] **T3. Confirmar configuración de Render.**
      Revisar con el responsable que las variables de Gemini, correo, `TRUST_PROXY`,
      `CLIENT_ORIGINS` y `NODE_ENV` estén definidas antes de desplegar.
      (RF: RF-7, RF-8, RF-9, RF-10)
      **Hecho cuando:** existe confirmación de las variables y ninguna clave aparece en
      el repositorio ni en el cliente.

- [x] **T4. Integrar en `main` y desplegar.**
      Fusionar `dev` con `--no-ff`, subir `main` y esperar a que `/api/v1/health` responda
      con `mode: "GEMINI"`.
      (RF: RF-4, RF-20)
      **Hecho cuando:** el servicio público informa el proveedor real y no hay errores de
      arranque en el panel.

- [x] **T5. Recorrido desplegado con cuenta ficticia.**
      Ejecutar registro, login, renovación, práctica con Gemini, cierre, feedback,
      estadísticas y borrado de cuenta contra la URL pública.
      (RF: RF-11 a RF-16)
      **Hecho cuando:** cada paso responde el código esperado y el feedback cita evidencia
      real; la cuenta queda eliminada.

- [x] **T6. Evidencia, etiqueta y documentación.**
      Crear `docs/evidencias/2026-11-29-beta-v1.md`, actualizar `README.md`,
      `docs/api.md` y `docs/registro-desarrollo.md`, y crear la etiqueta `beta-v1`.
      (RF: RF-17, RF-18, RF-19, RF-20)
      **Hecho cuando:** la evidencia describe lo ejecutado, la etiqueta existe en el
      remoto y la documentación coincide con el estado desplegado.
