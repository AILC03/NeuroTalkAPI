# Seguridad y privacidad

## Medidas acordadas

- Solo acceso propio, autenticado, a sesiones/mensajes/resultados y estadísticas.
- Evidencias con datos ficticios. No existe rol profesor con acceso a conversaciones ajenas.
- Nombre para mostrar, correo y contraseña como datos básicos; no recopilar diagnósticos.
- No registrar conversaciones, contraseñas, cookies, tokens ni claves en logs.
- Secretos de OpenAI y PostgreSQL exclusivamente en backend/gestor de secretos; nunca en variables públicas de Expo/Vercel.
- Explicar antes de usar IA real que se envían mensajes a un proveedor externo; no enviar nombre/correo innecesariamente.
- Eliminación de prácticas y cuenta con datos asociados; exclusión inmediata de estadísticas.
- No se incluye función de reportar respuestas inadecuadas en esta etapa.

## Propuestas de autenticación

JWT de acceso corto (15 minutos), refresh aleatorio de alta entropía (7 días), rotado y guardado como hash en AuthSession. Validar firma, algoritmo permitido, emisor, audiencia y expiración, así como vigencia de AuthSession para revocación inmediata. La eliminación de cuenta o recuperación de contraseña revoca todas sus sesiones.

Web: access en memoria; refresh HttpOnly/Secure. Con dominios predeterminados Vercel/Render podrían requerirse cookies `SameSite=None`, `credentials` y protección CSRF basada en token/origen; navegadores pueden bloquear cookies de terceros. Resolver dominios propios del mismo sitio o proxy de origen antes de dar autenticación web por concluida. No resolverlo guardando secretos en localStorage.

Android: refresh en SecureStore; no AsyncStorage para credenciales. Renovaciones concurrentes se coordinan en cliente para evitar rotaciones duplicadas.

Contraseñas con bcrypt (costo inicial propuesto 12, ajustar a Render) y rechazo explícito sobre 72 bytes UTF-8 para evitar truncamiento. Mínimo propuesto 12 caracteres. Tokens de verificación/reset en hash, uso único y caducidad propuesta de 24 horas / 30 minutos, respectivamente. Nunca imprimir enlaces secretos en logs del despliegue.

## Autorización e integridad

Filtrar por propietario desde el servicio/consulta, no después de devolver recursos. Usar 404 para IDs ajenos. Aplicar lo mismo a operaciones de respuesta, intervalos y feedback. No permitir que cliente elija roles ASSISTANT, proveedor no autorizado, contadores, timestamps o estado final directamente.

Validar entradas, tamaño total de JSON y cadenas. Usar Prisma/consultas parametrizadas; si se añade SQL para bloqueos, nunca concatenar entrada. Limitar CORS a orígenes aprobados (CORS no reemplaza autenticación ni CSRF). Respuestas del LLM se tratan como texto no confiable; no ejecutar HTML, comandos ni URLs automáticamente.

## Eliminación y conservación

La operación de borrado en la base activa será transaccional y física, con cascadas verificadas. Los procesos en curso no pueden restaurar datos eliminados. Borrar cuenta requiere confirmación y reautenticación propuesta.

**Pendiente antes de publicar:** plazo de conservación de conversaciones, expiración/purga de tokens, retención de backups y copias de proveedores. No prometer borrado inmediato en copias de seguridad o sistemas de terceros. La eliminación de la base activa no revierte el procesamiento externo ya realizado.

Los términos y el aviso legal definitivo deben revisarse para el contexto de operación; estos documentos técnicos no constituyen asesoría legal. La declaración de mayoría de edad propuesta no equivale a verificación documental.

## Costos y operación segura

Avance 2: modo SIMULATED sin clave ni llamadas OpenAI. Beta: habilitación explícita con presupuesto, límites de tokens y de solicitudes; revisar controles de gasto del proveedor sin suponer que una alerta impone un corte duro. Si falta presupuesto/configuración, rechazar inicio real con mensaje claro.

Separar base de desarrollo y demostración. Configurar conexión cifrada a Supabase, revisar límites de conexiones y no exponer una API de tablas accesible anónimamente. Revisar configuraciones de registros en Render/Vercel, no solo las del código. Health check público solo con estado, sin credenciales ni contenido sensible.
