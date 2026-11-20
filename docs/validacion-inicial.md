# Validación inicial

Este documento conserva las comprobaciones iniciales y las separa de la validación posterior. El estado actual de la implementación está en [desarrollo local](desarrollo-local.md) y [registro de desarrollo](registro-desarrollo.md). Las comprobaciones históricas de esta página no deben interpretarse como el estado actual si fueron reemplazadas por una ejecución posterior.

## Comprobaciones iniciales ejecutadas

Las siguientes comprobaciones corresponden a la preparación inicial del repositorio. La auditoría y las pruebas posteriores están resumidas en `registro-desarrollo.md`; no sustituir esta separación por un único estado histórico.

| Comprobación | Resultado |
| --- | --- |
| Entorno Node | v22.14.0 |
| Instalación de herramientas | `npm install --ignore-scripts`; lockfile creado |
| `prisma format` | Esquema formateado correctamente |
| `prisma validate` después del formato inicial | Esquema válido con Prisma 7.10.0 |
| Enlaces Markdown locales | Sin destinos inexistentes |
| `npm audit` inicial | Cuatro alertas de severidad alta; resueltas con el parche posterior |

Para validar se utilizó una URL ficticia mediante variable de entorno del proceso. No se creó `.env` con credenciales reales, no se abrió una conexión PostgreSQL, no se aplicaron migraciones ni se modificaron bases locales/remotas.

## Alertas de dependencias — resueltas

La auditoría inicial reportó `prisma`, `@prisma/config`, `deepmerge-ts` y `mysql2` en el árbol de dependencias de desarrollo. Incluía agotamiento de pila en deepmerge-ts y problemas de protocolo MySQL de mysql2; NeuroTalk usa PostgreSQL, pero eso no eliminaba el hallazgo del árbol instalado.

En la primera revisión, npm proponía un cambio de versión mayor; no se aplicó a ciegas. En la revisión posterior se encontró el parche estable **Prisma 7.10.1**, compatible con Node v22.14.0 y señalado por la auditoría como solución sin cambio de versión mayor.

### Corrección aplicada y comprobada

1. Fijar `prisma` en `7.10.1` en `package.json`.
2. Ejecutar `npm install --ignore-scripts` para actualizar `package-lock.json` y el árbol instalado, sin scripts de instalación.
3. Confirmar con `npm ls prisma @prisma/config deepmerge-ts mysql2`:
   - `prisma@7.10.1`
   - `@prisma/config@7.10.1`
   - `deepmerge-ts@8.0.2`
   - `mysql2@3.24.4`
4. Ejecutar `npm audit --json`: en aquella ejecución se reportaron cero vulnerabilidades para el lockfile auditado.
5. Ejecutar `npm run db:validate` con URL ficticia: **esquema válido con Prisma 7.10.1**.

No se usaron `audit fix --force`, overrides de dependencias transitivas, exclusiones de alertas ni versiones preliminares. No se cambió el esquema ni se ejecutaron migraciones. Esta conclusión fue válida para la ejecución histórica del lockfile; la auditoría actual está registrada en `desarrollo-local.md` y requiere seguimiento antes de desplegar.

## Pendiente de validación actual

- Pruebas manuales de navegador y accesibilidad del cliente Expo; pertenecen al repositorio hermano.
- Validación nativa Android, aplazada por ADR-007.
- Despliegues Render/Supabase/Vercel y autenticación entre dominios.
- Envío de correos, proveedor OpenAI, presupuestos y calidad de feedback.
- Pruebas de rendimiento y cualquier evidencia no registrada en `registro-desarrollo.md`.

Los casos de `pruebas.md` son la matriz de trazabilidad. La evidencia backend ejecutada está resumida en `registro-desarrollo.md`; no se debe inferir de ella validación de navegador, Android o despliegue.
