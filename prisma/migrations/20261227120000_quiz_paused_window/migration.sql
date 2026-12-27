BEGIN;

-- Resuming shifts activeQuestionStartedAt by the duration of the pause.
-- If the window closes while paused, charge only up to the last pause.
CREATE OR REPLACE FUNCTION arsnova_run_window() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  q text;
  closed_at timestamp;
BEGIN
  IF OLD."quizRunId" IS NULL OR OLD."currentRound" <> 1
     OR OLD."activeQuestionStartedAt" IS NULL OR NEW.status IN ('ACTIVE','PAUSED') THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'ACTIVE' THEN
    closed_at := timezone('UTC', clock_timestamp());
  ELSIF OLD.status = 'PAUSED' AND OLD."pausedFromStatus" = 'ACTIVE' THEN
    closed_at := OLD."statusChangedAt";
  ELSE
    RETURN NEW;
  END IF;

  SELECT "questionIds"[OLD."currentQuestion"+1] INTO q FROM "QuizRun" WHERE id=OLD."quizRunId";
  IF q IS NOT NULL THEN
    UPDATE "QuizRun" SET "answerWindows"=coalesce("answerWindows",'{}')||jsonb_build_object(q,
      jsonb_build_object('opened',extract(epoch FROM OLD."activeQuestionStartedAt")*1000,
        'accommodations',arsnova_window_accommodations(OLD."quizRunId"),
        'closed',extract(epoch FROM least(OLD."expiresAt",closed_at))*1000))
      WHERE id=OLD."quizRunId";
  END IF;
  RETURN NEW;
END $$;

COMMIT;
