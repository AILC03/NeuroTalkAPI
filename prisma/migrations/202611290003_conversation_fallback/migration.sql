-- Etapa 2: procedencia de cada respuesta y estado de degradación de la práctica.
ALTER TABLE "PracticeSession"
  ADD COLUMN "fallbackMode" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "fallbackAt" TIMESTAMPTZ(3);

ALTER TABLE "ReplyOperation"
  ADD COLUMN "provider" "ConversationProvider",
  ADD COLUMN "fallbackReason" VARCHAR(80);

-- Un modo de respaldo siempre tiene fecha; sin respaldo no hay fecha.
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_fallback_consistent" CHECK (
  ("fallbackMode" AND "fallbackAt" IS NOT NULL) OR (NOT "fallbackMode" AND "fallbackAt" IS NULL)
);

-- El motivo de respaldo solo existe si la respuesta la dio el simulador.
ALTER TABLE "ReplyOperation" ADD CONSTRAINT "ReplyOperation_fallback_reason_valid" CHECK (
  "fallbackReason" IS NULL OR "provider" = 'SIMULATED'
);
