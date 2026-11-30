-- Etapa 1 de la Beta: proveedor de IA real y trazabilidad del modelo.
-- ALTER TYPE ... ADD VALUE no puede usar el valor nuevo en la misma transacción,
-- por eso esta migración no lo referencia en DML ni en columnas nuevas.
ALTER TYPE "ConversationProvider" ADD VALUE IF NOT EXISTS 'GEMINI';

ALTER TABLE "PracticeSession" ADD COLUMN "providerModel" VARCHAR(120);

-- Consistencia: una práctica simulada no declara modelo externo.
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_model_matches_provider" CHECK (
  ("provider" = 'SIMULATED' AND "providerModel" IS NULL)
  OR ("provider" <> 'SIMULATED')
);
