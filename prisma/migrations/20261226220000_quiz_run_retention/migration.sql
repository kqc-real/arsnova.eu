BEGIN;
-- AlterTable
ALTER TABLE "QuizRun" ADD COLUMN     "holdUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "QuizRunControl" ADD COLUMN     "clusterIdentity" TEXT;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "accessRevokedAt" TIMESTAMP(3),
ADD COLUMN     "deletionRequestedAt" TIMESTAMP(3),
ADD COLUMN     "runBlockedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "QuizRunAudit" (
    "id" TEXT NOT NULL,
    "sessionHash" CHAR(64) NOT NULL,
    "runHash" CHAR(64),
    "action" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizRunAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuizRunAudit_createdAt_idx" ON "QuizRunAudit"("createdAt");


-- The legacy scheduler and older admin builds cannot cascade a bound room
-- into a partial hold. Only the isolated, explicitly scoped worker purges it.
CREATE FUNCTION arsnova_bound_room_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."quizRunContract"=1 AND (
    current_setting('arsnova.run_maintenance',true) IS DISTINCT FROM 'on'
    OR OLD."legalHoldUntil">timezone('UTC',clock_timestamp())
    OR EXISTS (SELECT FROM "QuizRun" r WHERE r."sessionId"=OLD.id
                AND r."holdUntil">timezone('UTC',clock_timestamp()))
 ) THEN RAISE EXCEPTION 'ARSNOVA_RUN_PROTECTED'; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER "Session_bound_delete" BEFORE DELETE ON "Session" FOR EACH ROW
 WHEN (OLD."quizRunContract"=1) EXECUTE FUNCTION arsnova_bound_room_delete();

-- Legacy 90-day cleanup must never delete material still bound to a held run.
-- The room lock serializes with both hold scopes and partial purge.
CREATE FUNCTION arsnova_retained_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE held timestamp;
BEGIN
 SELECT "legalHoldUntil" INTO held FROM "Session" WHERE id=OLD."sessionId" FOR UPDATE;
 IF held>timezone('UTC',clock_timestamp()) OR EXISTS (
   SELECT FROM "QuizRun" WHERE id=OLD."quizRunId" AND "holdUntil">timezone('UTC',clock_timestamp())
 ) THEN RETURN NULL; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER "BonusToken_retention" BEFORE DELETE ON "BonusToken" FOR EACH ROW
 WHEN (OLD."quizRunId" IS NOT NULL) EXECUTE FUNCTION arsnova_retained_record();
CREATE TRIGGER "SessionFeedback_retention" BEFORE DELETE ON "SessionFeedback" FOR EACH ROW
 WHEN (OLD."quizRunId" IS NOT NULL) EXECUTE FUNCTION arsnova_retained_record();
COMMIT;
