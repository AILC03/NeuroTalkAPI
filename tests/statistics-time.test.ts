import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidTimeZone, localDayKey, localDayStart, parseInstant, parseRange } from "../src/statistics/time.js";

test("el inicio del día local se convierte al instante UTC correcto", () => {
  // Tijuana en noviembre usa UTC-8.
  assert.equal(localDayStart("2026-11-29", "America/Tijuana").toISOString(), "2026-11-29T08:00:00.000Z");
  assert.equal(localDayStart("2026-11-29", "UTC").toISOString(), "2026-11-29T00:00:00.000Z");
});

test("el cambio de horario de verano no desplaza el inicio del día", () => {
  // Nueva York: 8 de marzo de 2026 cambia a EDT (UTC-4); el 7 sigue en EST (UTC-5).
  assert.equal(localDayStart("2026-03-07", "America/New_York").toISOString(), "2026-03-07T05:00:00.000Z");
  assert.equal(localDayStart("2026-03-08", "America/New_York").toISOString(), "2026-03-08T05:00:00.000Z");
  assert.equal(localDayStart("2026-03-09", "America/New_York").toISOString(), "2026-03-09T04:00:00.000Z");
});

test("la clave de día usa la zona y no UTC", () => {
  const instant = new Date("2026-11-30T02:00:00.000Z");
  assert.equal(localDayKey(instant, "UTC"), "2026-11-30");
  assert.equal(localDayKey(instant, "America/Tijuana"), "2026-11-29");
});

test("acepta fecha sola y fecha-hora con desplazamiento", () => {
  assert.equal(parseInstant("2026-11-29", "UTC").toISOString(), "2026-11-29T00:00:00.000Z");
  assert.equal(parseInstant("2026-11-29T10:30:00.000Z", "UTC").toISOString(), "2026-11-29T10:30:00.000Z");
  assert.throws(() => parseInstant("29/11/2026", "UTC"), { code: "INVALID_DATE" });
  assert.throws(() => parseInstant("2026-13-45", "UTC"), { status: 400 });
});

test("las zonas inválidas se detectan sin lanzar al validar", () => {
  assert.equal(isValidTimeZone("America/Tijuana"), true);
  assert.equal(isValidTimeZone("Marte/Olympus"), false);
});

test("el período aplica valores predeterminados y límites", () => {
  const now = new Date("2026-11-29T12:00:00.000Z");
  const range = parseRange({ timeZone: "UTC", now });
  assert.equal(range.to.getTime(), now.getTime());
  assert.equal((range.to.getTime() - range.from.getTime()) / 86_400_000, 30);
  assert.throws(() => parseRange({ timeZone: "UTC", now, from: "2026-11-29", to: "2026-11-29" }), { code: "INVALID_RANGE" });
  assert.throws(() => parseRange({ timeZone: "UTC", now, from: "2024-01-01", to: "2026-01-01" }), { code: "RANGE_TOO_LARGE" });
  const custom = parseRange({ timeZone: "UTC", from: "2026-11-01", to: "2026-11-30" });
  assert.equal(custom.from.toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(custom.to.toISOString(), "2026-11-30T00:00:00.000Z");
});
