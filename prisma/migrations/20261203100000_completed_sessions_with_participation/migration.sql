BEGIN;

LOCK TABLE "Session" IN SHARE ROW EXCLUSIVE MODE;

-- Die Kennung dient der Deduplizierung mit Q&A auch nach dem Session-Purge.
CREATE TABLE "SessionCompletionStatistic" (
  "date" DATE NOT NULL,
  "sessionId" TEXT NOT NULL,
  PRIMARY KEY ("date", "sessionId")
);

-- nextParticipantNumber zählt Erstbeitritte auch nach Teilnehmerlöschung.
INSERT INTO "SessionCompletionStatistic" ("sessionId", "date")
SELECT "id", COALESCE("endedAt", "statusChangedAt")::DATE
FROM "Session"
WHERE "status" = 'FINISHED' AND "nextParticipantNumber" >= 5;

CREATE FUNCTION arsnova_record_session_completion_statistic()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO "SessionCompletionStatistic" ("sessionId", "date")
  VALUES (NEW."id", COALESCE(NEW."endedAt", NEW."statusChangedAt")::DATE)
  ON CONFLICT ("date", "sessionId") DO NOTHING;
  RETURN NULL;
END;
$$;

CREATE TRIGGER "Session_record_completion_statistic"
AFTER INSERT OR UPDATE OF "status", "nextParticipantNumber" ON "Session"
FOR EACH ROW
WHEN (NEW."status" = 'FINISHED' AND NEW."nextParticipantNumber" >= 5)
EXECUTE FUNCTION arsnova_record_session_completion_statistic();

COMMIT;
