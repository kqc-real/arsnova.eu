BEGIN;

LOCK TABLE "QaQuestion" IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE "SessionQaDailyStatistic" (
  "date" DATE NOT NULL,
  "sessionId" TEXT NOT NULL,
  "contributions" INTEGER NOT NULL,
  PRIMARY KEY ("date", "sessionId")
);

INSERT INTO "SessionQaDailyStatistic" ("date", "sessionId", "contributions")
SELECT "createdAt"::DATE, "sessionId", COUNT(*)::INTEGER
FROM "QaQuestion"
GROUP BY "createdAt"::DATE, "sessionId";

CREATE FUNCTION arsnova_record_session_qa_daily_statistic()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO "SessionQaDailyStatistic" ("date", "sessionId", "contributions")
  VALUES (NEW."createdAt"::DATE, NEW."sessionId", 1)
  ON CONFLICT ("date", "sessionId") DO UPDATE SET
    "contributions" = "SessionQaDailyStatistic"."contributions" + 1;
  RETURN NULL;
END;
$$;

CREATE TRIGGER "QaQuestion_usage_day_count"
AFTER INSERT ON "QaQuestion"
FOR EACH ROW EXECUTE FUNCTION arsnova_record_session_qa_daily_statistic();

COMMIT;
