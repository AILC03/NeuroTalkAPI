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

/** Tamaño máximo de una respuesta del modelo, en puntos Unicode. */
export const MAX_REPLY_CHARS = 2_000;
