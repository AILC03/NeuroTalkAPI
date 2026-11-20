import { z } from "zod";
import { AppError } from "./errors.js";

export function parseInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, "VALIDATION_ERROR", "Revisa los campos de la solicitud.");
  return result.data;
}

export const uuid = z.uuid();
export const pageLimit = z.coerce.number().int().min(1).max(50).default(20);
export const difficulty = z.enum(["EASY", "MEDIUM", "HARD"]);
