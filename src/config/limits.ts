// Constantes de tiempo compartidas entre configuración y dominio.
// Un solo origen evita que el timeout del proveedor alcance el arrendamiento
// de la operación y descarte respuestas válidas.

/** Tiempo máximo que una operación de respuesta conserva su intento en PROCESSING. */
export const REPLY_LEASE_MS = 150_000;
