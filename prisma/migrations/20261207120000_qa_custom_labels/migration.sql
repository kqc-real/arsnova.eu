ALTER TABLE "Session" ADD COLUMN "qaCustomLabels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "QaQuestion" ADD COLUMN "moderationCustomLabel" VARCHAR(40);
