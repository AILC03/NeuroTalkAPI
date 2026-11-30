# Spec 006 — Seguridad, sesión y privacidad de la API

Etapa 6 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 5.

## Contexto y objetivo

La Beta ya tiene IA, feedback, estadísticas y correo. Antes de publicar falta cerrar
aspectos de seguridad que no bloquean la demostración local pero sí su uso real:
recuperación de sesión entre dominios, límites por IP detrás del proxy de Render,
dependencias con alertas, tokens caducados que nunca se purgan y ausencia de registro
de consentimientos.

El objetivo es dejar la API con comportamiento de sesión documentado y probado,
riesgos de dependencias revisados, purga de credenciales vencidas, consentimientos
registrados y logs sin datos sensibles.

## Usuarios / actores

- **Usuario de la Beta:** inicia sesión desde la web publicada.
- **Responsable:** revisa riesgos y acepta o corrige cada uno.
- **Render / Vercel:** infraestructura con IPs y dominios distintos.
- **Servicio backend:** aplica cookies, límites y purgas.

## Historias de usuario

- H1: Como usuario quiero seguir conectado al recargar la página y tras expirar el
  access token.
- H2: Como usuario quiero que mis conversaciones no queden accesibles por una sesión
  olvidada en otro dispositivo.
- H3: Como responsable quiero saber qué riesgos de dependencias quedan y por qué.
- H4: Como responsable quiero que los límites funcionen con la IP real del cliente
  detrás del proxy.

## Requisitos funcionales (criterios de aceptación en EARS)

### Sesión y cookies

- **RF-1:** CUANDO el cliente web renueve la sesión, EL SISTEMA aceptará el refresh solo
  por cookie `HttpOnly` y exigirá origen permitido y marcador `X-CSRF-Token`.
- **RF-2:** EL SISTEMA emitirá cookies con `Secure` y `SameSite=None` en producción y
  `SameSite=Lax` fuera de producción, sin exponer el refresh a JavaScript.
- **RF-3:** EL SISTEMA rotará el refresh en cada renovación y rechazará un refresh ya
  rotado, revocado o vencido.
- **RF-4:** CUANDO dos renovaciones lleguen con el mismo refresh, EL SISTEMA permitirá
  como máximo una.
- **RF-5:** EL SISTEMA documentará qué depende del servidor y qué del cliente para que
  la sesión sobreviva a una recarga y a un bloqueo de cookies de terceros.

### Límites y proxy

- **RF-6:** CUANDO el servicio se ejecute detrás de un proxy de confianza, EL SISTEMA
  usará la IP reportada por el proxy para los límites por IP.
- **RF-7:** EL SISTEMA activará esa confianza solo cuando la configuración lo indique;
  por defecto no confiará en encabezados de reenvío.
- **RF-8:** EL SISTEMA mantendrá límites separados para autenticación, mensajes y correo,
  sin compartir contadores entre rutas distintas.

### Purga de credenciales

- **RF-9:** EL SISTEMA eliminará sesiones vencidas o revocadas hace más de siete días y
  tokens de acción vencidos o consumidos hace más de siete días.
- **RF-10:** EL SISTEMA ejecutará la purga de forma oportunista en operaciones de
  autenticación, sin depender de un planificador externo ni bloquear la respuesta.
- **RF-11:** SI la purga falla, ENTONCES EL SISTEMA mantendrá la operación original y no
  devolverá error al usuario.

### Consentimientos

- **RF-12:** CUANDO una cuenta se registre, EL SISTEMA registrará los consentimientos
  requeridos con tipo, versión de política y fecha.
- **RF-13:** EL SISTEMA expondrá en el perfil qué consentimientos están aceptados y su
  versión, sin devolver identificadores internos.
- **RF-14:** EL SISTEMA permitirá revocar el consentimiento de procesamiento con IA y lo
  reflejará en las prácticas nuevas.
- **RF-15:** MIENTRAS no exista consentimiento de IA vigente, EL SISTEMA rechazará crear
  prácticas en modo real y permitirá el modo simulado.

### Dependencias y registros

- **RF-16:** EL SISTEMA actualizará las dependencias con alertas corregibles sin romper
  pruebas ni degradar versiones mayores.
- **RF-17:** SI una alerta no es corregible sin cambio mayor, ENTONCES EL SISTEMA
  documentará el paquete, la severidad, el uso real y la decisión de aceptarla o no.
- **RF-18:** EL SISTEMA no registrará tokens, cookies, contraseñas, contenido de
  conversaciones, direcciones de correo completas ni claves.
- **RF-19:** EL SISTEMA devolverá códigos de error propios ante fallos internos, sin
  mensajes de SQL, del proveedor de IA ni de Brevo.

## Requisitos no funcionales

- **Privacidad:** minimizar datos en logs y en respuestas; borrado en cascada intacto.
- **Seguridad:** ningún secreto en el cliente ni en Git; cookies sin acceso desde JS.
- **Operación:** sin planificador externo; compatible con el plan gratuito de Render.
- **Compatibilidad:** el modo simulado sigue funcionando sin configuración externa.
- **Pruebas:** verificación con base de datos real y transporte falso.

## Casos límite

- Refresh expirado, revocado o reutilizado.
- Renovación simultánea desde dos pestañas.
- Cookies bloqueadas por el navegador entre dominios distintos.
- Proxy con cabeceras falsificadas de IP.
- Purga ejecutada mientras hay sesiones activas.
- Consentimiento revocado con prácticas en curso.
- Registro con versión de política distinta a la vigente.
- Auditoría con alertas solo en dependencias de desarrollo.

## Fuera de alcance

- Cambios en el cliente o en Vercel.
- Dominio propio, WAF, pruebas de penetración o revisión externa.
- Segundo factor de autenticación.
- Retención de copias de seguridad del proveedor.
- Revisión legal de los textos de privacidad.

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- La sesión se documenta y verifica con cookies y rotación; el diagnóstico entre
  dominios queda registrado con evidencia de lo que corresponde al cliente.
- Los límites usan la IP real cuando el proxy está configurado.
- Existe purga verificada de sesiones y tokens vencidos.
- Los consentimientos se registran y se reflejan en el perfil.
- La auditoría queda ejecutada y cada alerta restante justificada.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Purga | Oportunista en operaciones de autenticación, sin planificador |
| Proxy | Confianza explícita por variable; desactivada por defecto |
| Consentimientos | Registrados al crear la cuenta, con versión de política |
| Auditoría | Corregir lo posible y documentar cada riesgo restante |

## Dudas abiertas

- [NECESITA ACLARACIÓN] ¿El registro debe exigir aceptación explícita de los tres
  consentimientos en el cuerpo de la solicitud, o se registran automáticamente con la
  versión vigente? Se propone exigir aceptación explícita.
- [NECESITA ACLARACIÓN] ¿La revocación del consentimiento de IA debe impedir crear
  prácticas reales de inmediato, o solo aplicar a prácticas nuevas? Se propone aplicar
  solo a prácticas nuevas, sin alterar las existentes.
- [NECESITA ACLARACIÓN] ¿Se acepta mantener las alertas de Prisma y `effect` si se
  confirma que solo afectan a herramientas de desarrollo? Se propone aceptarlas con
  justificación escrita.
