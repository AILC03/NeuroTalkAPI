# ADR-003 — JWT, bcrypt y sesiones revocables

**Estado:** JWT/bcrypt heredados del Avance 1; transporte, tiempos y refresh son propuestas técnicas.

## Contexto

Solo usuarios, Android/web y eliminación de cuenta. Supabase se eligió para PostgreSQL; no se aprobó cambiar la autenticación a otro servicio.

## Decisión

Backend gestiona autenticación propia: hash bcrypt, JWT de acceso corto y refresh aleatorio rotado cuyo hash se almacena en `AuthSession`. Validar vigencia de sesión para revocación inmediata. Nunca guardar contraseña reversible ni refresh en texto plano.

Web: access en memoria y refresh en cookie HttpOnly/Secure, con controles CSRF y configuración CORS. Android: refresh en almacenamiento seguro. La verificación/reset de correo se implementa en Beta mediante tokens de acción distintos a los tokens de acceso.

## Alternativas

- JWT largo sin estado: simple pero dificulta revocar tras borrado/cambio de contraseña; descartado como propuesta.
- Supabase Auth: alternativa válida, pero cambiaría diseño y responsabilidades; requiere nuevo acuerdo.
- Refresh en localStorage: exposición innecesaria ante XSS; descartado.

## Consecuencias

Más código y pruebas que delegar autenticación. Rotación, caducidad, recuperación y límites de intentos deben implementarse y probarse. Vercel/Render en dominios distintos pueden activar restricciones de cookies de terceros: evaluar proxy o dominios del mismo sitio temprano. No afirmar compatibilidad web hasta probar en navegadores reales.

Con bcrypt se rechazan contraseñas superiores a 72 bytes UTF-8; política de mínimo/costo se propone en seguridad. No hay login social ni modificación de correo en Avance 2.
