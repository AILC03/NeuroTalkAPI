-- Etapa 3: observaciones con evidencia verificable.
-- La tabla Feedback está vacía (0 filas verificadas), por lo que se redefine el tipo
-- de las listas sin migración de datos.
ALTER TABLE "Feedback" DROP COLUMN "strengths", DROP COLUMN "practiceAreas";

ALTER TABLE "Feedback"
  ADD COLUMN "strengths" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "practiceAreas" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "fallbackUsed" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_lists_are_arrays" CHECK (
  jsonb_typeof("strengths") = 'array' AND jsonb_typeof("practiceAreas") = 'array'
);
