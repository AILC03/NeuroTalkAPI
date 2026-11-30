# Tareas — Spec 004: Historial avanzado y estadísticas

Ordenadas por dependencia. Una tarea a la vez, pruebas primero, y detenerse al
marcarla. Referencia: [plan](plan.md) y [spec](spec.md).

**Entrega:** cada tarea se cierra con un commit propio en la rama `dev`, con el
código, sus pruebas y la documentación afectada.

**Estado:** aprobadas el 29 de noviembre de 2026.

---

- [x] **T1. Constantes y conversión de zona horaria.**
      Añadir `STATISTICS_DEFAULT_DAYS = 30` y `STATISTICS_MAX_DAYS = 366` a
      `src/config/limits.ts`; crear `src/statistics/time.ts` para convertir fecha local
      del perfil a instantes UTC y agrupar por día local.
      (RF: RF-3, RF-4, RF-10)
      **Hecho cuando:** las pruebas cubren día local, cambio de horario de verano y zona
      inválida sin dependencias nuevas.

- [x] **T2. Filtros del historial.**
      Aceptar `provider`, `from` y `to` en `GET /practices`, validar el intervalo y el
      rango máximo, y añadir `hasFeedback` a cada elemento.
      (RF: RF-1 a RF-6)
      **Hecho cuando:** las pruebas verifican filtros combinados, rango invertido,
      rango excesivo, `hasFeedback` y paginación con filtros.

- [x] **T3. Totales y duración de estadísticas.**
      Crear `src/statistics/service.ts` con la definición única de práctica elegible y la
      suma de segundos desde los intervalos de actividad, en SQL parametrizado.
      (RF: RF-7, RF-8, RF-9, RF-16)
      **Hecho cuando:** los totales coinciden con datos de prueba y excluyen prácticas
      sin participación, no finalizadas, eliminadas y de otro proveedor.

- [x] **T4. Actividad diaria y distribuciones.**
      Agregar actividad por día local y distribución por categoría y dificultad.
      (RF: RF-10, RF-11)
      **Hecho cuando:** las pruebas comparan las cifras con un conjunto conocido y
      verifican que los días se calculan en la zona del perfil.

- [x] **T5. Escenario frecuente y empate.**
      Devolver el escenario más frecuente con su conteo, `null` sin datos y
      `frequentScenarioTie` cuando haya empate, con orden alfabético estable.
      (RF: RF-12, RF-13, RF-14)
      **Hecho cuando:** las pruebas cubren caso único, empate, sin datos y práctica
      eliminada que alteraría el conteo.

- [x] **T6. Ruta y contrato de estadísticas.**
      Implementar `GET /api/v1/statistics` con `provider` obligatorio, período por
      defecto de 30 días y respuesta con período, zona horaria y definición.
      (RF: RF-7, RF-15, RF-17)
      **Hecho cuando:** las pruebas REST verifican 401 sin sesión, 400 con proveedor o
      período inválido y 200 con el contrato completo.

- [x] **T7. Documentación.**
      Actualizar `docs/api.md`, `src/README.md`, `src/practices/README.md` y
      `docs/registro-desarrollo.md` con filtros, métricas y definición de elegibilidad.
      (RF: RF-15, RF-17)
      **Hecho cuando:** la documentación coincide con el contrato probado y no presenta
      las métricas como progreso.

- [x] **T8. Verificación de la etapa.**
      Ejecutar typecheck, pruebas, build y `prisma validate`; comprobar que la
      agregación no carga prácticas en memoria y que historial y estadísticas coinciden.
      (RF: RF-9, RF-16)
      **Hecho cuando:** la suite queda en verde y la verificación cruzada entre historial
      y estadísticas queda registrada.
      *Completada el 29 de noviembre de 2026:* 97 pruebas aprobadas; la prueba cruzada
      verifica que el historial filtrado por proveedor coincide con el total de
      estadísticas y que la suma de segundos excluye pausas.
