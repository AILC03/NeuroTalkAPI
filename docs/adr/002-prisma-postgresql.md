# ADR-002 — Persistencia relacional y versionado de escenarios

**Estado:** PostgreSQL/Prisma y conservación del contexto aprobados; diseño detallado propuesto.

## Contexto

Los escenarios se cargarán por código y podrán evolucionar. Cambiarlos no debe alterar conversaciones existentes. Deben preservarse relaciones, integridad y borrado por propietario.

## Decisión

PostgreSQL local en desarrollo y Supabase para demostración; Prisma con migraciones revisadas. Separar `Scenario` de `ScenarioVersion` inmutable y guardar configuración efectiva en `PracticeSession.scenarioSnapshot`.

Modelo incluye intervalos de actividad, operaciones de respuesta y sesiones de autenticación además de las cinco entidades iniciales. IDs UUID y tiempos UTC son propuestas técnicas. El versionado y snapshot son complementarios: referencia de catálogo más configuración efectiva reproducible.

## Alternativas

- Editar el único registro de escenario: modifica semántica de prácticas anteriores; descartado.
- Solo JSON para todo: pierde restricciones y consultas claras; usar JSON solo para configuración flexible, no para mensajes/relaciones principales.
- Solo restricciones de Prisma: insuficiente para índices parciales, límites concurrentes y máquina de estados.

## Consecuencias

Se mantienen versiones antiguas referenciadas; desactivar en lugar de borrar catálogo. Unicidad y cascadas se expresan en Prisma; restricciones restantes requieren SQL y servicios transaccionales. El esquema validado no prueba integridad completa hasta ejecutar migraciones/pruebas sobre PostgreSQL.

Prisma 7.10.1 se fija como herramienta del esquema para reproducibilidad; revisar compatibilidad del cliente/adaptador cuando se implemente ejecución, sin adoptar versiones preliminares automáticamente.

Actualización histórica de seguridad: la base inicial usaba 7.10.0. Se aplicó el parche estable 7.10.1 para resolver cuatro alertas del árbol de desarrollo, sin cambiar arquitectura ni versión mayor. Se actualizaron el manifiesto y lockfile; la auditoría de esa fecha no reportó vulnerabilidades y el esquema quedó validado. La auditoría vigente y sus pendientes están en `../desarrollo-local.md`.
