-- OpenCode no se usa: el proveedor real de la Beta es Gemini.
-- PostgreSQL no permite quitar valores de un enum; se recrea el tipo.
-- El CHECK que usa "provider" debe retirarse antes y volver a crearse después.
ALTER TABLE "PracticeSession" DROP CONSTRAINT "PracticeSession_model_matches_provider";
ALTER TABLE "PracticeSession" ALTER COLUMN "provider" DROP DEFAULT;

CREATE TYPE "ConversationProvider_new" AS ENUM ('SIMULATED', 'GEMINI');

ALTER TABLE "PracticeSession"
  ALTER COLUMN "provider" TYPE "ConversationProvider_new"
  USING "provider"::text::"ConversationProvider_new";

DROP TYPE "ConversationProvider";
ALTER TYPE "ConversationProvider_new" RENAME TO "ConversationProvider";
ALTER TABLE "PracticeSession" ALTER COLUMN "provider" SET DEFAULT 'SIMULATED';

ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_model_matches_provider" CHECK (
  ("provider" = 'SIMULATED' AND "providerModel" IS NULL)
  OR ("provider" <> 'SIMULATED')
);
