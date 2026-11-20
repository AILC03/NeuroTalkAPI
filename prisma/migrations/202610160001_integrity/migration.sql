-- Restricciones que Prisma no expresa en el modelo declarativo.
ALTER TABLE "User" ADD CONSTRAINT "User_email_normalized" CHECK ("email" = lower(btrim("email")));
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_count_valid" CHECK ("userMessageCount" BETWEEN 0 AND 30);
ALTER TABLE "PracticeSession" ADD CONSTRAINT "PracticeSession_finished_valid" CHECK (
  ("status" = 'COMPLETED' AND "finishedAt" IS NOT NULL AND "finishedAt" >= "startedAt" AND "finishReason" IS NOT NULL)
  OR ("status" <> 'COMPLETED' AND "finishedAt" IS NULL)
);
ALTER TABLE "PracticeActivity" ADD CONSTRAINT "PracticeActivity_dates_valid" CHECK ("endedAt" IS NULL OR "endedAt" >= "startedAt");
ALTER TABLE "Message" ADD CONSTRAINT "Message_content_valid" CHECK (
  length(btrim("content")) > 0 AND ("role" <> 'USER' OR char_length("content") <= 2000)
);
ALTER TABLE "Message" ADD CONSTRAINT "Message_sequence_positive" CHECK ("sequence" > 0);
ALTER TABLE "Message" ADD CONSTRAINT "Message_role_identifiers" CHECK (
  ("role" = 'USER' AND "clientMessageId" IS NOT NULL AND "replyOperationId" IS NULL)
  OR ("role" = 'ASSISTANT' AND "clientMessageId" IS NULL AND "replyOperationId" IS NOT NULL)
);
CREATE UNIQUE INDEX "PracticeActivity_one_open" ON "PracticeActivity" ("sessionId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX "ReplyOperation_one_pending" ON "ReplyOperation" ("sessionId") WHERE "status" IN ('PENDING', 'PROCESSING');
CREATE UNIQUE INDEX "ReplyOperation_one_initial" ON "ReplyOperation" ("sessionId") WHERE "sourceMessageId" IS NULL;
