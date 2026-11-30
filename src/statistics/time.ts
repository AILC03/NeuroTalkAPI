import { AppError } from "../http/errors.js";
import { STATISTICS_DEFAULT_DAYS, STATISTICS_MAX_DAYS } from "../config/limits.js";

const DAY_MS = 86_400_000;

export function isValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Desplazamiento de la zona respecto a UTC en un instante concreto. */
function zoneOffsetMs(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(instant);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
  return asUtc - instant.getTime();
}

/** Instante UTC correspondiente al inicio del día local `YYYY-MM-DD`. */
export function localDayStart(date: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new AppError(400, "INVALID_DATE", "Usa fechas en formato YYYY-MM-DD.");
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const wallClock = Date.UTC(year, month - 1, day, 0, 0, 0);
  // Date.UTC desborda meses/días inválidos: se compara para rechazarlos.
  if (new Date(wallClock).getUTCDate() !== day || new Date(wallClock).getUTCMonth() !== month - 1) {
    throw new AppError(400, "INVALID_DATE", "La fecha no existe en el calendario.");
  }
  // Dos pasadas resuelven el desplazamiento cuando el cambio de horario cae ese día.
  let result = wallClock;
  for (let index = 0; index < 2; index += 1) result = wallClock - zoneOffsetMs(new Date(result), timeZone);
  return new Date(result);
}

/** Fecha local `YYYY-MM-DD` de un instante. */
export function localDayKey(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
  return parts;
}

/** Interpreta `YYYY-MM-DD` en la zona o una fecha-hora ISO con desplazamiento. */
export function parseInstant(value: string, timeZone: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return localDayStart(value, timeZone);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new AppError(400, "INVALID_DATE", "Fecha u hora inválida.");
  return parsed;
}

export interface RangeInput {
  from?: string;
  to?: string;
  timeZone: string;
  now?: Date;
}

/**
 * Ventana `[from, to)`. Sin parámetros usa los últimos `STATISTICS_DEFAULT_DAYS` días.
 * Rechaza rangos invertidos, vacíos o mayores al máximo permitido.
 */
export function parseRange(input: RangeInput) {
  const now = input.now ?? new Date();
  const to = input.to ? parseInstant(input.to, input.timeZone) : now;
  const from = input.from
    ? parseInstant(input.from, input.timeZone)
    : new Date(to.getTime() - STATISTICS_DEFAULT_DAYS * DAY_MS);
  if (from.getTime() >= to.getTime()) throw new AppError(400, "INVALID_RANGE", "El inicio del período debe ser anterior al final.");
  if (to.getTime() - from.getTime() > STATISTICS_MAX_DAYS * DAY_MS) {
    throw new AppError(400, "RANGE_TOO_LARGE", "El período máximo es de 366 días.");
  }
  return { from, to };
}
