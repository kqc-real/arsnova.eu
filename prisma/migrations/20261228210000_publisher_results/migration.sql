BEGIN;
ALTER TABLE "QuizRun" ADD COLUMN "publisherProjection" JSONB,
 DROP CONSTRAINT "QuizRun_award_state",
 ADD CONSTRAINT "QuizRun_award_state" CHECK ("awardState" IN ('OPEN','NONE','ISSUED') OR
   (origin='PUBLISHER' AND "endedAt" IS NOT NULL AND "awardState"='PURGED'));

-- Der Test ersetzt nur in seinem Wegwerfcluster die Zeitquelle.
CREATE FUNCTION arsnova_result_now() RETURNS timestamp LANGUAGE SQL VOLATILE AS $$
 SELECT timezone('UTC',clock_timestamp())
$$;

CREATE FUNCTION arsnova_publisher_due(binding jsonb, finished timestamp)
RETURNS boolean LANGUAGE SQL VOLATILE AS $$
 SELECT finished IS NOT NULL AND finished + CASE binding#>>'{rules,results,retention}'
   WHEN '24H' THEN interval '24 hours' WHEN 'NONE' THEN interval '0' END <= arsnova_result_now()
$$;

-- Snapshot under the very same lock for manual transitions, channel switches
-- and delayed expiry. A zero-award decision is terminal too.
CREATE OR REPLACE FUNCTION arsnova_finalize_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE limit_n integer; quiz_name text; issued integer;
BEGIN
  IF OLD.origin NOT IN ('OWN','PUBLISHER') OR OLD."endedAt" IS NOT NULL OR NEW."endedAt" IS NULL OR OLD."awardState"<>'OPEN' THEN RETURN NEW; END IF;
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

-- Das Ende ist auch nach einem Wechsel der Live-Kopie unveränderlich.
CREATE FUNCTION arsnova_guard_publisher_end() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.origin='PUBLISHER' AND OLD."endedAt" IS NOT NULL AND OLD."endedAt" IS DISTINCT FROM NEW."endedAt" THEN
   RAISE EXCEPTION 'ARSNOVA_PUBLISHER_END_IMMUTABLE';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER "QuizRun_guard_publisher_end" BEFORE UPDATE OF "endedAt" ON "QuizRun"
 FOR EACH ROW EXECUTE FUNCTION arsnova_guard_publisher_end();

-- Die Schutztrigger und der Worker entscheiden mit derselben Zeitquelle.
CREATE OR REPLACE FUNCTION arsnova_bound_room_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."quizRunContract"=1 AND (
    current_setting('arsnova.run_maintenance',true) IS DISTINCT FROM 'on'
    OR OLD."legalHoldUntil">arsnova_result_now()
    OR EXISTS (SELECT FROM "QuizRun" r WHERE r."sessionId"=OLD.id
                AND r."holdUntil">arsnova_result_now())
 ) THEN RAISE EXCEPTION 'ARSNOVA_RUN_PROTECTED'; END IF;
 RETURN OLD;
END $$;
CREATE OR REPLACE FUNCTION arsnova_retained_record() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE held timestamp;
BEGIN
 SELECT "legalHoldUntil" INTO held FROM "Session" WHERE id=OLD."sessionId" FOR UPDATE;
 IF held>arsnova_result_now() OR EXISTS (
   SELECT FROM "QuizRun" WHERE id=OLD."quizRunId" AND "holdUntil">arsnova_result_now()
 ) THEN RETURN NULL; END IF;
 RETURN OLD;
END $$;

-- Raum und Lauf immer in derselben Reihenfolge sperren wie beim Hold.
-- Der leere Lauf bleibt als Bezug für den Kanal und als Sperre gegen erneute Vergabe.
CREATE FUNCTION arsnova_purge_result(sid text, rid text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE ids text[]; run_hold boolean; room_hold boolean;
BEGIN
 SELECT coalesce("legalHoldUntil">arsnova_result_now(),false) INTO room_hold
 FROM "Session" WHERE id=sid FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT "questionIds",coalesce("holdUntil">arsnova_result_now(),false) INTO ids,run_hold
 FROM "QuizRun" WHERE id=rid AND "sessionId"=sid AND origin='PUBLISHER'
   AND "awardState"<>'PURGED' AND arsnova_publisher_due("publisherBinding","endedAt") FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 -- Projektionen sind keine vom Hold erfassten Originale.
 UPDATE "QuizRun" SET "publisherProjection"=NULL WHERE id=rid AND "publisherProjection" IS NOT NULL;
 DELETE FROM "HiddenWordCloudEntry" WHERE "sessionId"=sid AND "questionId"=ANY(ids);
 IF room_hold OR run_hold THEN RETURN false; END IF;
 DELETE FROM "SessionFeedback" WHERE "quizRunId"=rid;
 DELETE FROM "BonusToken" WHERE "quizRunId"=rid;
 IF EXISTS (SELECT FROM "BonusToken" WHERE "quizRunId"=rid)
    OR EXISTS (SELECT FROM "SessionFeedback" WHERE "quizRunId"=rid) THEN
   RAISE EXCEPTION 'ARSNOVA_INCOMPLETE_RESULT_PURGE';
 END IF;
 -- Kaskade umfasst Vote und die ausgewählten Antworten.
 DELETE FROM "QuizRunParticipant" WHERE "quizRunId"=rid;
 UPDATE "QuizRun" SET "questionProgress"=NULL,"answerWindows"=NULL,"finalScores"=NULL,"awardState"='PURGED'
   WHERE id=rid;
 UPDATE "Session" SET "questionProgress"=NULL WHERE id=sid AND "quizRunId"=rid AND "questionProgress" IS NOT NULL;
 RETURN true;
END $$;

-- Bis zum Commit kann ausschließlich der abschließende Befehl den Bericht lesen.
-- Auch SQL-Ablauf, Kanalwechsel und konkurrierende Abschlüsse gehen hier durch.
CREATE FUNCTION arsnova_close_publisher() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM arsnova_purge_result(NEW."sessionId",NEW.id);
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER "QuizRun_erase_at_close" AFTER UPDATE OF "endedAt" ON "QuizRun"
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
 WHEN (NEW.origin='PUBLISHER' AND OLD."endedAt" IS NULL AND NEW."endedAt" IS NOT NULL)
 EXECUTE FUNCTION arsnova_close_publisher();
COMMIT;
