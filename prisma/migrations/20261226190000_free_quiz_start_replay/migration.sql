-- Additive. Existing rooms and existing attach replays have no prepared upload.
ALTER TABLE "SessionQuizAttachReplay" ADD COLUMN "uploadHash" CHAR(64);
CREATE TABLE "FreeQuizStartReplay" (
    "operationId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "encryptedEnvelope" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FreeQuizStartReplay_pkey" PRIMARY KEY ("operationId")
);
CREATE UNIQUE INDEX "FreeQuizStartReplay_sessionId_key" ON "FreeQuizStartReplay"("sessionId");
CREATE INDEX "FreeQuizStartReplay_expiresAt_idx" ON "FreeQuizStartReplay"("expiresAt");
ALTER TABLE "FreeQuizStartReplay" ADD CONSTRAINT "FreeQuizStartReplay_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
