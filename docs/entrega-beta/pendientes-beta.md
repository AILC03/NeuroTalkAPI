# Pendientes del backend para la Beta funcional

Trabajo abierto en `neurotalk-api` para entregar la Beta funcional demostrable al
profesor. No sustituye al SRS, al contrato REST ni a `registro-desarrollo.md`:
describe lo que falta y cómo comprobarlo.

**Alcance:** únicamente backend. Gemini (nivel gratuito), retroalimentación,
historial, estadísticas, correo, seguridad de la API, migraciones y pruebas.

**Fuera de alcance:**

- Implementación del cliente: pantallas, navegación, accesibilidad visual y
  despliegue en Vercel. Se abordará con una guía de integración posterior.
- Validación Android y pruebas nativas, salvo autorización nueva.
- Cómo se especifica cada funcionalidad con SDD.

**Base ya implementada:** autenticación y perfil, catálogo de nueve escenarios,
prácticas con límite y snapshot, chat simulado con idempotencia, pausa/reanudación
(conservando respuestas válidas ya generadas), cierre, resultado básico, borrado de
prácticas y cuenta.

**Base del modelo de datos:** ya existen `Feedback`, `AuthActionToken`,
`UserConsent`, `feedbackStatus` y el enum `ConversationProvider`. Falta conectarlos
con servicios, rutas y pruebas.

---

## Etapa 1 — Preparar Gemini sin costo

- [ ] Crear el proyecto en Google AI Studio con nivel gratuito y confirmar la cuota del modelo.
- [ ] Confirmar en AI Studio la cuota gratuita de `gemini-3.8-flash` y anotarla con fecha.
- [x] Ampliar `ConversationProvider` para representar `GEMINI` y crear su migración, sin alterar prácticas existentes.
- [x] Añadir configuración de servidor: clave, modelo `gemini-3.8-flash`, timeout de 120 s y proveedor permitido.
- [x] Elevar el arrendamiento de la operación a 150 s para que supere el timeout y no se descarten respuestas válidas.
- [x] Validar la configuración al arrancar; fallar de forma explícita si el modo real está incompleto.
- [x] Confirmar que la clave solo existe en el entorno del backend y nunca en respuestas ni logs.

Detalle y evidencia: `specs/001-preparar-gemini/tasks.md`. Las cuotas de AI Studio
quedan pendientes de consulta real, y las migraciones se aplican a Supabase al
integrar la Beta en `main`.

**Cuota observada el 29 de noviembre de 2026 en AI Studio (categoría “Modelos de
texto de salida”, orden RPM / TPM / RPD):**

| Modelo | RPM | TPM | RPD | Viabilidad |
| --- | --- | --- | --- | --- |
| Gemini 3.8 Flash | 5 | 250 000 | 20 | No alcanza: una práctica de 30 turnos necesita ~31 solicitudes |
| Gemini 3.5 Flash Lite | 15 | 250 000 | 500 | Viable: permite unas 16 prácticas completas al día |

**Hecho cuando:** la configuración inválida impide iniciar el modo real con mensaje claro y ninguna respuesta HTTP expone la clave.

## Etapa 2 — Conversación real

- [x] Implementar el proveedor de Gemini cumpliendo el contrato `ConversationProvider`.
- [x] Construir el contexto desde el snapshot, dificultad, personaje y contexto opcional.
- [x] Excluir del envío correo, nombre y cualquier identidad del usuario.
- [x] Tratar la respuesta del modelo como texto no confiable: sin HTML, comandos ni enlaces ejecutables.
- [x] Aplicar timeout de 120 s, menor que el arrendamiento de 150 s de la operación.
- [x] Normalizar y probar cuota agotada (429), error del proveedor, timeout y respuesta vacía con respaldo identificado; el bloqueo por seguridad falla sin respaldo.
- [x] Conservar el mensaje confirmado y la operación recuperable en todos los fallos.
- [x] Garantizar una sola respuesta por turno y descartar resultados de intentos invalidados por reintento, cierre o borrado, no por pausa.
- [x] Mantener `SIMULATED` como valor por defecto y disponible para pruebas.
- [x] Exponer el origen de cada respuesta y si la práctica quedó en modo de respaldo.

**Hecho cuando:** una práctica real completa turnos con Gemini, no duplica respuestas bajo concurrencia, reintento o cierre, y cada fallo probado deja la operación en un estado recuperable.

## Etapa 3 — Retroalimentación

- [x] Definir y documentar el mínimo de mensajes de participación elegibles, coherente con las reglas de negocio vigentes.
- [x] Implementar `POST /practices/:id/feedback` con reserva idempotente y estados de `feedbackStatus`.
- [x] Generar una salida estructurada según el modelo `Feedback` y validarla; rechazar formatos fuera de contrato.
- [x] Exigir evidencia de la conversación y prohibir diagnósticos, puntuación global y afirmaciones no sustentadas.
- [x] Persistir `model`, `promptVersion` y `rubricVersion` junto con el resultado.
- [x] Implementar estado `INSUFFICIENT` sin inventar observaciones.
- [x] Implementar `POST /practices/:id/feedback/retry` solo para fallos recuperables y sin crear un segundo resultado visible.
- [x] Resolver vencimiento de arrendamiento y respuestas tardías sin duplicar feedback.
- [x] Permitir solo prácticas propias, finalizadas y del proveedor correspondiente.
- [x] Completar `GET /practices/:id/result` con métricas reales y feedback disponible.

Detalle y evidencia: `specs/003-retroalimentacion/tasks.md`. La generación es manual;
una solicitud al proveedor por intento. Falta aplicar las migraciones a Supabase al
integrar en `main`.

**Hecho cuando:** el feedback cita evidencia real, su estructura se valida, la elegibilidad se respeta y ningún reintento o respuesta tardía genera dos resultados.

## Etapa 4 — Historial y estadísticas

- [x] Añadir al listado de prácticas los filtros `from`, `to` y `provider` con validación de intervalo `[from, to)`.
- [x] Documentar el comportamiento de paginación y orden con los nuevos filtros.
- [x] Implementar `GET /statistics` con período explícito y zona horaria del perfil.
- [x] Calcular sesiones finalizadas elegibles, segundos de práctica, actividad por día y distribución por categoría, dificultad y escenario frecuente.
- [x] Separar datos por proveedor y excluir prácticas eliminadas o sin participación.
- [x] Devolver ceros y listas vacías cuando no haya datos, con `frequentScenario: null`.
- [x] Verificar consultas con historiales grandes sin cargar todo en memoria.

Detalle y evidencia: `specs/004-historial-estadisticas/tasks.md`. La agregación se
resuelve en SQL y la verificación cruzada confirma que historial y estadísticas
coinciden.

**Hecho cuando:** historial y estadísticas coinciden con datos de prueba, respetan zona horaria, filtros y modos, y las pruebas cubren los casos vacíos y de empate.

## Etapa 5 — Cuenta y correo

- [ ] Elegir el servicio de correo gratuito y configurar remitente verificado.
- [x] Implementar `POST /auth/verification/request` sin exponer el token en la respuesta.
- [x] Implementar `POST /auth/verification/confirm` consumiendo un token de un solo uso y con caducidad.
- [x] Implementar `POST /auth/password-reset/request` con respuesta genérica que no enumere cuentas.
- [x] Implementar `POST /auth/password-reset/confirm` revocando todas las sesiones.
- [x] Almacenar solo el hash de los tokens y limitar solicitudes repetidas sin bloquear reenvíos legítimos.
- [ ] Registrar aceptación de avisos y procesamiento con IA según `UserConsent`.
- [x] No registrar enlaces con tokens, direcciones completas ni contenido del correo.

Detalle y evidencia: `specs/005-cuenta-correo/tasks.md`. Brevo está implementado y
probado con transporte falso; falta configurar la clave, el remitente verificado y la
URL pública, y ejecutar un envío real.

**Hecho cuando:** verificación y recuperación funcionan de extremo a extremo, los tokens se consumen una sola vez y los enlaces no aparecen en logs.

## Etapa 6 — Sesión, seguridad y privacidad de la API

- [ ] Diagnosticar la renovación de sesión entre dominios y documentar qué corresponde a la API y qué al cliente.
- [ ] Verificar cookies `HttpOnly`/`Secure`/`SameSite`, `credentials` y validación de origen y marcador CSRF.
- [ ] Revisar la auditoría de dependencias y resolver o justificar cada riesgo aplicable antes de publicar.
- [ ] Revisar el rate limiting detrás del proxy de Render y configurar la confianza en el proxy si corresponde.
- [ ] Definir purga de tokens caducados y de sesiones revocadas.
- [ ] Revisar que errores y logs no expongan SQL, proveedor ni datos personales.

**Hecho cuando:** el diagnóstico de sesión queda documentado con evidencia, las cookies y orígenes se comportan según contrato y las auditorías quedan revisadas por escrito.

## Etapa 7 — Validación y entrega del backend

- [ ] Ejecutar typecheck, pruebas, build y auditoría en `neurotalk-api`.
- [ ] Ejecutar integración en `TEST_DATABASE_URL` con sufijo `_test`, limpiando solo recursos propios.
- [ ] Probar fallos visibles: cuota agotada, timeout, error del proveedor y reintento.
- [ ] Verificar migraciones aplicadas en desarrollo y en Supabase con la conexión de sesión.
- [ ] Comprobar el health y el contrato real del servicio desplegado en Render.
- [ ] Actualizar `docs/api.md`, `docs/desarrollo-local.md`, `docs/registro-desarrollo.md` y README de módulos.
- [ ] Registrar evidencias de pruebas ejecutadas con fecha y entorno.

**Hecho cuando:** todas las verificaciones se ejecutaron realmente, la documentación coincide con el servicio desplegado y cada pendiente cerrado tiene evidencia registrada.

---

## Riesgos abiertos

| Riesgo | Respuesta prevista |
| --- | --- |
| Cuota gratuita agotada o variable durante la demostración | Mensajes conservados, estado recuperable y simulador disponible aparte |
| Contenido del nivel gratuito usado para mejorar productos | Datos ficticios, aviso previo y alcance limitado a demostración |
| Cookies bloqueadas entre dominios | Diagnóstico temprano y responsabilidad compartida con el cliente |
| Dependencias con alertas sin corregir | Revisar antes de publicar; no degradar versión mayor para silenciar avisos |
| Afirmar pruebas o despliegues no ejecutados | Registrar solo lo comprobado, con fecha y entorno |

## Después de este documento

Al cerrar estas etapas se redactará la guía de integración del frontend a partir del
contrato realmente implementado: autenticación y cookies, conversación y polling,
feedback, historial, estadísticas, errores e idempotencia.
