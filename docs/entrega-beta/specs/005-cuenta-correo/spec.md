# Spec 005 — Correo, verificación y recuperación de cuenta

Etapa 5 de la [entrega de la Beta](../../pendientes-beta.md). Solo backend
(`neurotalk-api`). Depende de las etapas 1 a 4.

## Contexto y objetivo

Hoy una cuenta no puede verificar su correo ni recuperar la contraseña: si el usuario
la olvida, pierde el acceso. El esquema ya incluye `AuthActionToken` con hash, propósito,
caducidad y consumo, pero ningún flujo lo utiliza.

El objetivo es enviar correos transaccionales con **Brevo** para verificar el correo y
restablecer la contraseña, con tokens de un solo uso, caducidad, protección contra
enumeración de cuentas y sin exponer credenciales ni enlaces en respuestas o logs.

## Usuarios / actores

- **Usuario de la Beta:** verifica su correo o recupera el acceso.
- **Responsable:** configura el remitente y la clave de Brevo en el backend.
- **Brevo:** proveedor de correo transaccional.
- **Servicio backend:** genera, hashea, envía y consume tokens.

## Historias de usuario

- H1: Como usuario quiero verificar que el correo de mi cuenta es mío.
- H2: Como usuario que olvidó su contraseña quiero recuperar el acceso sin pedir ayuda
  manual.
- H3: Como usuario quiero que un enlace viejo o reutilizado no funcione.
- H4: Como responsable quiero que el sistema no revele si un correo está registrado.

## Requisitos funcionales (criterios de aceptación en EARS)

### Verificación de correo

- **RF-1:** CUANDO una cuenta autenticada solicite verificación, EL SISTEMA responderá
  202 sin devolver el token ni el enlace.
- **RF-2:** EL SISTEMA generará un token aleatorio de alta entropía, guardará solo su
  hash y lo asociará al propósito `VERIFY_EMAIL` con caducidad de 24 horas.
- **RF-3:** CUANDO se emita un token nuevo del mismo propósito, EL SISTEMA invalidará los
  anteriores sin consumirlos en falso.
- **RF-4:** CUANDO se confirme un token válido, EL SISTEMA marcará `emailVerifiedAt` y
  responderá 204.
- **RF-5:** SI el token está vencido, ya fue usado o no existe, ENTONCES EL SISTEMA
  responderá 400 con mensaje genérico, sin distinguir el motivo.
- **RF-6:** SI la cuenta ya está verificada, ENTONCES EL SISTEMA responderá 204 sin
  enviar correo adicional.

### Recuperación de contraseña

- **RF-7:** CUANDO se solicite recuperación, EL SISTEMA responderá 202 siempre, exista o
  no la cuenta, con el mismo mensaje.
- **RF-8:** SI la cuenta existe, EL SISTEMA enviará un token `RESET_PASSWORD` con
  caducidad de 30 minutos; si no existe, no enviará nada ni dejará rastro distinguible.
- **RF-9:** CUANDO se confirme un token válido con una contraseña que cumpla las reglas,
  EL SISTEMA actualizará el hash, consumirá el token y revocará **todas** las sesiones de
  la cuenta.
- **RF-10:** SI el token es inválido, vencido o ya usado, ENTONCES EL SISTEMA responderá
  400 sin indicar cuál de los casos ocurrió.
- **RF-11:** EL SISTEMA aplicará las mismas reglas de contraseña que el registro, sin
  recortar ni truncar.

### Envío de correo

- **RF-12:** EL SISTEMA enviará los correos mediante Brevo desde el backend, con la clave
  solo en el entorno del servidor.
- **RF-13:** EL SISTEMA usará un remitente verificado y un enlace construido con la URL
  pública configurada; no aceptará el destino desde el cliente.
- **RF-14:** EL SISTEMA incluirá en el correo el propósito, la caducidad y una instrucción
  clara; el contenido estará en español y no incluirá la contraseña.
- **RF-15:** SI Brevo rechaza o no responde al enviar un correo de verificación
  autenticado, ENTONCES EL SISTEMA responderá 503 con mensaje propio, sin exponer la
  respuesta del proveedor.
- **RF-16:** SI falla el envío de recuperación, EL SISTEMA mantendrá la respuesta 202 y
  registrará el fallo internamente sin datos personales.
- **RF-17:** EL SISTEMA no registrará tokens, enlaces completos, direcciones de correo ni
  contenido del mensaje en logs.

### Protección y abuso

- **RF-18:** EL SISTEMA limitará las solicitudes de verificación y recuperación por
  usuario, IP y correo, con valores medibles en configuración.
- **RF-19:** EL SISTEMA almacenará solo el hash del token y nunca el valor en claro.
- **RF-20:** EL SISTEMA permitirá un máximo de tokens activos por propósito y usuario.
- **RF-21:** EL SISTEMA responderá igual ante correos registrados y no registrados, sin
  diferencias de cuerpo ni de código de estado.

## Requisitos no funcionales

- **Costo:** proveedor en plan gratuito; sin campañas ni listas de marketing.
- **Seguridad:** tokens de 32 bytes, hash con el mismo mecanismo de los refresh tokens;
  comparación sin filtrar tiempos por mensaje distinto.
- **Privacidad:** solo se envía el nombre para mostrar y el enlace; sin conversaciones.
- **Resiliencia:** un fallo de correo no invalida la cuenta ni el cierre de prácticas.
- **Configuración:** remitente, URL pública y clave validados al arrancar el modo correo.
- **Pruebas:** transporte de correo inyectable; ninguna prueba envía correos reales.

## Casos límite

- Solicitar verificación sin sesión.
- Solicitar verificación de una cuenta ya verificada.
- Dos solicitudes seguidas: solo el último enlace sirve.
- Token usado dos veces.
- Token vencido.
- Recuperación para correo inexistente.
- Recuperación mientras hay sesiones activas en dos dispositivos.
- Contraseña de más de 72 bytes UTF-8.
- Brevo sin cuota, con clave inválida o timeout.
- Enlace abierto después de cambiar la contraseña.

## Fuera de alcance

- Cambio de correo de la cuenta.
- Segundo factor, códigos por SMS o preguntas de seguridad.
- Notificaciones de seguridad por correo.
- Gestión de rebotes, quejas o webhooks de Brevo.
- Plantillas visuales avanzadas o campañas de marketing.
- Cambios de interfaz.

## Criterios de finalización

- Todos los RF cubiertos por al menos una prueba automatizada y la suite en verde.
- Verificación y recuperación funcionan de extremo a extremo con un correo real propio.
- Los tokens son de un solo uso, caducan y no aparecen en respuestas ni logs.
- La recuperación revoca todas las sesiones anteriores.
- Un correo inexistente produce la misma respuesta que uno existente.
- Ninguna prueba automatizada envía correos reales ni consume cuota.

## Decisiones acordadas con el responsable

| Tema | Decisión |
| --- | --- |
| Proveedor | Brevo, plan gratuito |
| Verificación de correo | Requiere sesión iniciada |
| Caducidad | Verificación 24 h; recuperación 30 min |
| Tokens | 32 bytes aleatorios, solo hash en base; un solo uso |
| Revocación | Cambiar contraseña revoca todas las sesiones |

## Dudas abiertas

- [NECESITA ACLARACIÓN] ¿La verificación de correo será obligatoria para iniciar nuevas
  prácticas en la Beta, o queda opcional para la demostración?
- [NECESITA ACLARACIÓN] ¿El correo se envía con contenido propio del backend o con una
  plantilla creada en Brevo? Se propone contenido propio para no depender de una plantilla
  externa.
- [NECESITA ACLARACIÓN] ¿El remitente será una dirección verificada o un dominio propio?
  Se propone dirección verificada mientras no exista dominio.
