BEGIN;
-- Only exceptions to the normal timer are needed for historical counts.
-- Closing a window and setting an accommodation both lock the same room.
CREATE FUNCTION arsnova_window_accommodations(run_id text) RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT coalesce(jsonb_object_agg(m."participantId",p."timerAccommodation"),'{}'::jsonb)
  FROM "QuizRunParticipant" m
  JOIN "Participant" p ON p.id=m."participantId" AND p."sessionId"=m."sessionId"
  JOIN "QuizRun" r ON r.id=m."quizRunId" AND r."sessionId"=m."sessionId"
  JOIN "Quiz" q ON q.id=r."quizId"
  WHERE m."quizRunId"=run_id AND q."enableTimerAccommodation"
    AND p."timerAccommodation" IN ('OFF','EXTENDED')
$$;

-- Older windows lack a preference history. Freeze the last known state
-- once so later changes cannot continue to rewrite their reports.
UPDATE "QuizRun" r SET "answerWindows"=(
  SELECT jsonb_object_agg(w.key, w.value || jsonb_build_object(
    'accommodations', arsnova_window_accommodations(r.id)))
  FROM jsonb_each(r."answerWindows") w
) WHERE r."answerWindows" IS NOT NULL AND r."answerWindows"<>'{}'::jsonb;

CREATE OR REPLACE FUNCTION arsnova_run_window() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE q text;
BEGIN
  IF OLD."quizRunId" IS NULL OR OLD.status<>'ACTIVE' OR OLD."currentRound"<>1
     OR OLD."activeQuestionStartedAt" IS NULL OR NEW.status IN ('ACTIVE','PAUSED') THEN RETURN NEW; END IF;
  SELECT "questionIds"[OLD."currentQuestion"+1] INTO q FROM "QuizRun" WHERE id=OLD."quizRunId";
  IF q IS NOT NULL THEN
   UPDATE "QuizRun" SET "answerWindows"=coalesce("answerWindows",'{}')||jsonb_build_object(q,
     jsonb_build_object('opened',extract(epoch FROM OLD."activeQuestionStartedAt")*1000,
      'accommodations',arsnova_window_accommodations(OLD."quizRunId"),
      'closed',extract(epoch FROM least(OLD."expiresAt",timezone('UTC',clock_timestamp())))*1000))
     WHERE id=OLD."quizRunId";
  END IF;
  RETURN NEW;
END $$;
COMMIT;
