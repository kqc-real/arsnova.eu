BEGIN;

CREATE TABLE "QuickFeedbackParticipationStatistic" (
  "date" DATE NOT NULL,
  "sessionId" TEXT NOT NULL,
  PRIMARY KEY ("date", "sessionId")
);

ALTER TABLE "PlatformStatistic"
  ADD COLUMN "quickFeedbackParticipationTrackedFrom" DATE;

COMMIT;
