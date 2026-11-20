# Convenciones de trabajo de NeuroTalk API

- Avance 2 prioriza exclusivamente web; móvil quedó pendiente por decisión del responsable. No iniciar Android Studio ni emuladores durante esta etapa.

- Documentación en español; nombres de código en inglés.
- Cada carpeta de código propio dentro de `src` debe tener README.md con responsabilidad, archivos, reglas relevantes, seguridad, pruebas y pendientes. Actualizarlo cuando cambie su implementación.
- `src/generated/prisma` pertenece al generador: no editar ni mantener documentación manual dentro. Su explicación está en `src/generated/README.md`.
- Actualizar `docs/registro-desarrollo.md` y el estado de `docs/api.md` al completar módulos. Distinguir código implementado, pruebas realmente ejecutadas y planes pendientes.
- No leer/imprimir credenciales de `.env`, tokens o conversaciones para depurar. Nunca agregarlos a Git, documentación ni logs.
- Pruebas de integración exclusivamente en TEST_DATABASE_URL independiente con sufijo `_test` (insensible a mayúsculas), limpiando solo recursos creados por la prueba. No truncar tablas ni resetear bases compartidas.
- Conservar idempotencia, autorización por propietario, límites concurrentes y snapshots de escenarios. No editar versiones ya publicadas para cambiar su contenido.
- Avance 2 utiliza SIMULATED; no agregar llamadas a OpenAI ni costos externos sin habilitación/presupuesto explícitos.
- Antes de dar una etapa por terminada, ejecutar typecheck, pruebas, build y auditoría cuando corresponda. No afirmar pruebas Android/navegador o despliegues que no se hayan realizado.
