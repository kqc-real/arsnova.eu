BEGIN;

CREATE TABLE "QuickFeedbackParticipationStatistic" (
  "date" DATE NOT NULL,
  "sessionId" TEXT NOT NULL,
  PRIMARY KEY ("date", "sessionId")
);

ALTER TABLE "PlatformStatistic"
  ADD COLUMN "quickFeedbackParticipationTrackedFrom" DATE;

INSERT INTO "PlatformStatistic" ("id", "quickFeedbackParticipationTrackedFrom", "updatedAt")
VALUES ('default', timezone('UTC', CURRENT_TIMESTAMP)::DATE, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET
  "quickFeedbackParticipationTrackedFrom" = EXCLUDED."quickFeedbackParticipationTrackedFrom";

COMMIT;
