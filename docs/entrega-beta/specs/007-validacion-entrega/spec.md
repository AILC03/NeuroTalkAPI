# Spec 007 — Validación y entrega de la Beta

Etapa 7 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 6.

## Contexto y objetivo

El backend tiene IA real, feedback, estadísticas, correo y cierre de seguridad,
verificado en local con base de pruebas. Falta demostrar que el conjunto funciona
**desplegado**, aplicar las migraciones pendientes y dejar evidencia de lo comprobado.

El objetivo es publicar la Beta sin afirmar nada que no se haya ejecutado: migraciones
aplicadas, variables configuradas, recorrido real contra la URL pública y registro de
resultados con fecha y entorno.

## Usuarios / actores

- **Responsable:** autoriza el despliegue y verifica el panel de Render.
- **Profesor:** recibe la demostración y las evidencias.
- **Servicio desplegado:** API en Render con base en Supabase.
- **Cliente web:** ya publicado; consume la API.

## Historias de usuario

- H1: Como responsable quiero publicar la versión verificada sin romper el servicio
  actual.
- H2: Como responsable quiero saber exactamente qué se probó y qué no.
- H3: Como profesor quiero una demostración reproducible con datos ficticios.
- H4: Como usuario quiero poder volver a una versión anterior si algo falla.

## Requisitos funcionales (criterios de aceptación en EARS)

### Verificación previa

- **RF-1:** EL SISTEMA pasará typecheck, pruebas, build y `prisma validate` antes de
  desplegar, sin pruebas omitidas.
- **RF-2:** EL SISTEMA ejecutará la auditoría de dependencias y registrará el resultado
  con las alertas aceptadas y su justificación.
- **RF-3:** EL SISTEMA verificará que ningún secreto, `.env` ni credencial esté
  versionado.

### Migraciones

- **RF-4:** CUANDO se autoricen las migraciones, EL SISTEMA las aplicará a Supabase con
  la conexión de sesión, no con el pooler transaccional.
- **RF-5:** EL SISTEMA verificará que las seis migraciones figuran aplicadas y que las
  prácticas existentes conservan su proveedor.
- **RF-6:** SI una migración falla, ENTONCES EL SISTEMA detendrá el despliegue y no
  continuará con la siguiente.

### Configuración del servicio

- **RF-7:** EL SISTEMA desplegará con `CONVERSATION_PROVIDER=GEMINI`,
  `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_TIMEOUT_MS=120000`,
  `TRUST_PROXY=true` y `NODE_ENV=production`.
- **RF-8:** EL SISTEMA exigirá `CLIENT_ORIGINS` con el origen exacto del cliente, sin
  barra final.
- **RF-9:** EL SISTEMA requerirá `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS` y `APP_WEB_URL`
  juntos, o dejará el correo deshabilitado respondiendo 503 en esos endpoints.
- **RF-10:** EL SISTEMA confirmará que la clave de Gemini y la de Brevo no aparecen en
  respuestas, logs ni variables públicas del cliente.

### Verificación desplegada

- **RF-11:** CUANDO el servicio esté activo, EL SISTEMA responderá `/api/v1/health` con
  el proveedor real y sin datos sensibles.
- **RF-12:** EL SISTEMA permitirá registrar una cuenta ficticia con consentimientos,
  iniciar sesión y recuperar la sesión con refresh por cookie.
- **RF-13:** EL SISTEMA permitirá crear una práctica real, intercambiar al menos un turno
  con Gemini y obtener el detalle con `provider: GEMINI`.
- **RF-14:** EL SISTEMA permitirá finalizar, solicitar feedback, consultar el resultado y
  las estadísticas de esa cuenta.
- **RF-15:** EL SISTEMA permitirá eliminar la cuenta ficticia y confirmar que desaparece
  de historial y estadísticas.
- **RF-16:** SI algún paso del recorrido falla, ENTONCES EL SISTEMA registrará el fallo
  con fecha, endpoint y código, sin incluir credenciales ni contenido de conversación.

### Evidencias y reversión

- **RF-17:** EL SISTEMA dejará evidencia en `docs/evidencias/` con fecha, versión del
  código, entorno, pasos ejecutados y resultado.
- **RF-18:** EL SISTEMA documentará cómo volver a la versión anterior en Render y qué
  migraciones son irreversibles.
- **RF-19:** EL SISTEMA actualizará `README.md`, `docs/api.md` y
  `docs/registro-desarrollo.md` con el estado real de la entrega.
- **RF-20:** EL SISTEMA marcará el commit desplegado con una etiqueta de versión.

## Requisitos no funcionales

- **Honestidad:** distinguir lo comprobado de lo previsto; no afirmar pruebas Android ni
  de navegador no ejecutadas.
- **Costo:** permanecer en planes gratuitos; sin facturación habilitada.
- **Privacidad:** la verificación desplegada usa datos ficticios y borra la cuenta al
  terminar.
- **Continuidad:** el servicio actual sigue funcionando durante la verificación.
- **Trazabilidad:** cada resultado indica qué versión del código se probó.

## Casos límite

- Migración ya aplicada previamente.
- Servicio en reposo que tarda en responder el primer request.
- Cuota gratuita de Gemini agotada durante la verificación.
- Correo deshabilitado por configuración incompleta.
- Origen del cliente mal configurado y CORS rechazando el recorrido.
- Cookies bloqueadas entre dominios: el recorrido con `curl` no las ejercita.
- Fallo a mitad del recorrido con cuenta ficticia ya creada.
- Necesidad de revertir tras un despliegue defectuoso.

## Fuera de alcance

- Cambios en el cliente o en Vercel.
- Pruebas en navegador real (las ejecuta quien tenga la web; se registrarán aparte).
- Pruebas Android o nativas.
- Dominio propio, escalado o monitoreo avanzado.
- Facturación o mejora de planes.

## Criterios de finalización

- La suite completa pasa sin omisiones antes de desplegar.
- Las seis migraciones están aplicadas en Supabase y verificadas.
- El servicio desplegado responde `health` con `mode: GEMINI`.
- El recorrido de RF-12 a RF-15 se ejecuta contra la URL pública y queda registrado.
- Existe evidencia con fecha y versión, y una etiqueta de versión en Git.
- La documentación describe el estado real, sin exagerar pruebas.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Migraciones | Se aplican al integrar en `main`, con conexión de sesión |
| Cuenta de verificación | Ficticia, creada y eliminada en el mismo recorrido |
| Despliegue | Lo autoriza el responsable; la rama `dev` se integra a `main` |
| Costo | Solo planes gratuitos; sin facturación |

## Dudas abiertas

- [NECESITA ACLARACIÓN] ¿El recorrido desplegado lo ejecuto yo contra la URL pública con
  una cuenta ficticia, o prefieres hacerlo tú y pasarme el resultado?
- [NECESITA ACLARACIÓN] ¿Se autoriza el merge de `dev` a `main` y el push que dispara el
  despliegue en Render, o lo harás tú manualmente?
- [NECESITA ACLARACIÓN] ¿Se etiqueta como `beta-v1` o prefieres otro nombre de versión?
