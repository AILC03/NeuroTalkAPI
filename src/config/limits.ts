// Constantes compartidas entre configuración y dominio.
// Un solo origen evita que el timeout del proveedor alcance el arrendamiento
// de la operación y descarte respuestas válidas.

/** Tiempo máximo que una operación de respuesta conserva su intento en PROCESSING. */
export const REPLY_LEASE_MS = 150_000;

/** Turnos recientes que se envían al proveedor real en cada solicitud. */
export const PROMPT_HISTORY_LIMIT = 20;

/** Respaldos consecutivos que degradan la práctica al simulador. */
export const CONSECUTIVE_FALLBACK_LIMIT = 3;

/** Período predeterminado de estadísticas, en días. */
export const STATISTICS_DEFAULT_DAYS = 30;

/** Período máximo consultable en estadísticas e historial, en días. */
export const STATISTICS_MAX_DAYS = 366;

/** Vigencia del enlace de verificación de correo (24 horas). */
export const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/** Vigencia del enlace de recuperación de contraseña (30 minutos). */
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

/** Ventana y máximo de solicitudes de correo por usuario, IP y dirección. */
export const EMAIL_RATE_WINDOW_MS = 60 * 60 * 1000;
export const EMAIL_RATE_LIMIT = 5;

/** Versión vigente de los textos de consentimiento registrados en la Beta. */
export const PRIVACY_POLICY_VERSION = "beta-1";

/** Retención de sesiones y tokens ya vencidos o revocados antes de purgarlos. */
export const PURGE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Tamaño máximo de una respuesta del modelo, en puntos Unicode. */
export const MAX_REPLY_CHARS = 2_000;
