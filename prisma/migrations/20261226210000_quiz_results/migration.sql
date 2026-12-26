BEGIN;
-- DropIndex
DROP INDEX "SessionFeedback_sessionId_participantId_key";

-- AlterTable
ALTER TABLE "BonusToken" ADD COLUMN     "quizRunId" TEXT,
ADD COLUMN     "revokedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "QuizRun" ADD COLUMN     "finalScores" JSONB;

-- AlterTable
ALTER TABLE "SessionFeedback" ADD COLUMN     "quizRunId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BonusToken_quizRunId_participantId_key" ON "BonusToken"("quizRunId", "participantId");

-- CreateIndex
CREATE INDEX "SessionFeedback_sessionId_participantId_idx" ON "SessionFeedback"("sessionId", "participantId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionFeedback_quizRunId_participantId_key" ON "SessionFeedback"("quizRunId", "participantId");

-- AddForeignKey
ALTER TABLE "BonusToken" ADD CONSTRAINT "BonusToken_quizRunId_fkey" FOREIGN KEY ("quizRunId") REFERENCES "QuizRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionFeedback" ADD CONSTRAINT "SessionFeedback_quizRunId_fkey" FOREIGN KEY ("quizRunId") REFERENCES "QuizRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The old key remains unique for all unbound reviews. Do not assign by current occupancy.
CREATE UNIQUE INDEX "SessionFeedback_legacy_unique" ON "SessionFeedback"("sessionId","participantId") WHERE "quizRunId" IS NULL;

-- Snapshot under the very same lock for manual transitions, channel switches
-- and delayed expiry. A zero-award decision is terminal too.
CREATE FUNCTION arsnova_finalize_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE limit_n integer; quiz_name text; issued integer;
BEGIN
  IF OLD.origin<>'OWN' OR OLD."endedAt" IS NOT NULL OR NEW."endedAt" IS NULL OR OLD."awardState"<>'OPEN' THEN RETURN NEW; END IF;
  SELECT "bonusTokenCount",name INTO limit_n,quiz_name FROM "Quiz" WHERE id=NEW."quizId";
  -- effective-vote-v1 selects the same round for everyone on a question.
  WITH valid AS (
    SELECT v.*,max(round) OVER(PARTITION BY "questionId") AS effective
    FROM "Vote" v WHERE v."quizRunId"=NEW.id AND v.round IN (1,2)
      AND NEW."questionProgress"->v."questionId"->>'state' IN ('OPENED','COMPLETED')
  ), totals AS (
    SELECT m."participantId" AS id,coalesce(sum(v.score),0) AS score,
      coalesce(sum(v."responseTimeMs") FILTER (WHERE v.score>0 AND v.round=1),0) AS millis
    FROM "QuizRunParticipant" m LEFT JOIN valid v ON v."participantId"=m."participantId" AND v.round=v.effective
    WHERE m."quizRunId"=NEW.id GROUP BY m."participantId"
  ), ranked AS (
    SELECT *, row_number() OVER (ORDER BY score DESC,millis,id) AS position FROM totals
  )
  SELECT coalesce(jsonb_agg(to_jsonb(ranked) ORDER BY position),'[]') INTO NEW."finalScores" FROM ranked;
  -- Preserve the synchronous last-question gate. Partial runs cannot be re-finalized later.
  IF limit_n>0 AND NEW."questionProgress" ? NEW."questionIds"[cardinality(NEW."questionIds")] THEN
    INSERT INTO "BonusToken"(id,token,"sessionId","quizRunId","participantId",nickname,"quizName","totalScore",rank,"generatedAt")
    SELECT gen_random_uuid()::text,'BNS-'||substr(code,1,4)||'-'||substr(code,5,4),NEW."sessionId",NEW.id,p.id,p.nickname,quiz_name,t.score,t.position,NEW."endedAt"
    FROM jsonb_to_recordset(NEW."finalScores") t(id text,score integer,position integer)
    JOIN "Participant" p ON p.id=t.id AND p."sessionId"=NEW."sessionId"
    CROSS JOIN LATERAL (
      SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',1+(get_byte(uuid_send(gen_random_uuid()),0)%32),1),'') AS code
      FROM generate_series(1,8) WHERE p.id IS NOT NULL
    ) c
    WHERE t.score>0 AND t.position<=limit_n;
    GET DIAGNOSTICS issued=ROW_COUNT;
  END IF;
  NEW."awardState" := CASE WHEN issued>0 THEN 'ISSUED' ELSE 'NONE' END;
  RETURN NEW;
END $$;
CREATE TRIGGER "QuizRun_final" BEFORE UPDATE OF "endedAt" ON "QuizRun" FOR EACH ROW EXECUTE FUNCTION arsnova_finalize_run();
ALTER TABLE "QuizRun" ADD COLUMN "answerWindows" JSONB;
-- Keep the actual answer interval apart from the reading phase.
CREATE FUNCTION arsnova_run_window() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE q text;
BEGIN
  IF OLD."quizRunId" IS NULL OR OLD.status<>'ACTIVE' OR OLD."currentRound"<>1
     OR OLD."activeQuestionStartedAt" IS NULL OR NEW.status IN ('ACTIVE','PAUSED') THEN RETURN NEW; END IF;
  SELECT "questionIds"[OLD."currentQuestion"+1] INTO q FROM "QuizRun" WHERE id=OLD."quizRunId";
  IF q IS NOT NULL THEN
   UPDATE "QuizRun" SET "answerWindows"=coalesce("answerWindows",'{}')||jsonb_build_object(q,
     jsonb_build_object('opened',extract(epoch FROM OLD."activeQuestionStartedAt")*1000,
      'closed',extract(epoch FROM least(OLD."expiresAt",timezone('UTC',clock_timestamp())))*1000))
     WHERE id=OLD."quizRunId";
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Session_run_window" AFTER UPDATE OF status ON "Session" FOR EACH ROW EXECUTE FUNCTION arsnova_run_window();
COMMIT;
