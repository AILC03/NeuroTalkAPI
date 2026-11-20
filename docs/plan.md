# Plan incremental de implementación

Sin estimaciones por horas personales. Referencia: Avance 2 en un mes. Este orden prioriza un flujo demostrable y no constituye código ya desarrollado.

Actualización de implementación: repositorios Git independientes; backend con autenticación/perfil, catálogo, prácticas y chat simulado. Migraciones aplicadas localmente y 33 pruebas backend aprobadas, incluidas integración/concurrencia. El cliente Expo vive en el repositorio hermano y no se toma como evidencia desde este repositorio. Avance 2 prioriza la validación web; móvil queda pendiente por ADR-007. Ver `registro-desarrollo.md` y `desarrollo-local.md`; las actividades siguientes conservan la secuencia de planificación, no sustituyen este estado verificado.

## Etapa 0 — Base documental (actual)

- [x] Alcance, reglas y ADRs iniciales.
- [x] Modelo Prisma y diccionario preliminares.
- [x] Contrato REST y casos de aceptación.
- [ ] Resolver/revisar propuestas técnicas con el responsable antes de implementar los módulos afectados.

## Etapa 1 — Estructura y autenticación

- Crear repositorios independientes y remotos cuando se autorice; no heredar accidentalmente el Git de la carpeta personal.
- Backend Express/TypeScript, validación de entorno, manejo de errores y health check mínimo.
- Cliente Expo/TypeScript, navegación, formularios y cliente HTTP.
- Instalar Prisma Client/adaptador PostgreSQL de la misma línea de versión y dependencias de ejecución.
- Crear migración revisada con restricciones SQL del diccionario, ejecutarla en PostgreSQL local aislado y generar cliente.
- Implementar registro/login/refresh/logout, perfil y borrado de cuenta con autorización.
- Probar P-01 a P-03 y protección de secretos.

**Salida histórica:** cuenta real de prueba que inicia/cierra sesión en Android y web; datos persistentes, sin correos todavía. Para Avance 2, la salida vigente es solo web según ADR-007.

## Etapa 2 — Catálogo y primer flujo vertical

- Seed idempotente de nueve escenarios y versiones; guion completo de entrevista para tres dificultades.
- Biblioteca, detalle, configuración y contexto opcional.
- Crear prácticas, lista de pendientes, snapshot y límite de cinco con bloqueo transaccional.
- Interfaz de proveedor simulado; señalización de modo demostración.
- Probar catálogo, versión inmutable y creación concurrente.

**Salida:** comenzar una entrevista con configuración conservada y mensaje inicial correcto.

## Etapa 3 — Chat persistido

- Envíos con idempotencia, secuencia y operaciones de respuesta recuperables.
- Completar guiones de los demás escenarios y dificultades.
- Estados de carga/fallo/reintento; sin edición de mensajes enviados.
- Aviso a 25, cierre a 30, pausa manual/inactividad/reanudación y registro temporal.
- Resultado básico real y aviso de feedback futuro.
- Borrado de prácticas y recuperación ante recarga/desconexión/reinicio.
- Ejecutar pruebas de concurrencia, límites, cascadas y fallos.

**Salida:** flujo completo simulado, sin OpenAI, demostrable con PostgreSQL.

## Etapa 4 — Despliegue y evidencias del Avance 2

- Supabase de demostración con conexión segura y migración controlada.
- Backend en Render, exportación web Expo en Vercel.
- Resolver transporte de autenticación web entre dominios y CORS; no declararlo listo solo porque funciona en localhost.
- Validar Android con Expo y definir si la demostración usará APK; revisar condiciones de compilación gratuitas antes de depender de servicios remotos.
- Pruebas E2E, accesibilidad básica, capturas ficticias y README de ejecución.

**Salida:** Avance 2 ejecutable con evidencias, sin afirmar que feedback/dashboard ya existen.

## Posterior — Beta final

1. Verificación de correo y recuperación; textos y mecanismos de privacidad.
2. Historial completo y estadísticas descriptivas separadas por proveedor.
3. Activar OpenAI al final, con modelo y presupuesto aprobados; conservar simulador para pruebas gratuitas.
4. Feedback validado, recuperación de fallos y evaluación de calidad/no diagnóstico.
5. Pruebas finales y documentación de límites reales de la Beta.

## Riesgos y respuesta

| Riesgo | Acción |
| --- | --- |
| Consumo accidental de IA | Simulador predeterminado, pruebas sin clave, proveedor real bloqueado por configuración |
| Límites de servicios gratuitos | Verificar cuotas/condiciones y mantener ejecución local reproducible |
| Suspensión/reinicio de Render | Operaciones persistidas, recuperación por vencimiento; no depender de timers en memoria |
| Cookies web bloqueadas | Probar temprano proxy/origen o dominios del mismo sitio |
| Doble envío/sesión sexta | Bloqueos, unicidad, idempotencia y pruebas con PostgreSQL real |
| OneDrive sincroniza secretos/dependencias | Gitignore no impide sincronización de OneDrive; revisar qué carpetas se respaldan y quién tiene acceso |
