BEGIN;
-- Rotate public document IDs as one group, including earlier snapshots without
-- a source ID. A previously saved server-quiz/proof pair can upgrade via bind.
ALTER TABLE "Quiz" ADD COLUMN "legacyHistoryScopeId" UUID;
WITH exposed AS MATERIALIZED (
  SELECT "historyScopeId" AS old_id, gen_random_uuid() AS new_id
  FROM "Quiz" WHERE "historyScopeId" IS NOT NULL
  GROUP BY "historyScopeId"
  HAVING bool_or("historyScopeId" = "sourceQuizId")
    OR (count("sourceQuizId") = 0 AND "historyScopeId"::text NOT LIKE 'de50%')
)
UPDATE "Quiz" q SET "legacyHistoryScopeId" = e.old_id, "historyScopeId" = e.new_id
FROM exposed e WHERE q."historyScopeId" = e.old_id;
COMMIT;
