BEGIN;

-- Der Insert-Trigger ist der gemeinsame Schreibschutz, auch für direkte
-- Inserts älterer App-Versionen. Der schwächere Lock serialisiert Änderungen
-- der Session weiterhin und lässt unabhängige Fremdschlüsselprüfungen zu.
CREATE OR REPLACE FUNCTION arsnova_enforce_qa_question_insert_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  session_row "Session"%ROWTYPE;
  participant_question_count INTEGER;
BEGIN
  SELECT session.*
  INTO session_row
  FROM "Session" AS session
  WHERE session."id" = NEW."sessionId"
  FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ARSNOVA_SESSION_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF NOT arsnova_session_qa_channel_joinable(session_row) THEN
    IF timezone('UTC', clock_timestamp()) >= session_row."expiresAt" THEN
      RAISE EXCEPTION 'ARSNOVA_SESSION_ENDED' USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION 'ARSNOVA_QA_CLOSED' USING ERRCODE = 'P0001';
  END IF;

  SELECT (
    SELECT COUNT(*)::INTEGER
    FROM "QaQuestion" AS question
    WHERE question."sessionId" = participant."sessionId"
      AND question."participantId" = participant."id"
  )
  INTO participant_question_count
  FROM "Participant" AS participant
  WHERE participant."id" = NEW."participantId"
    AND participant."sessionId" = NEW."sessionId";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ARSNOVA_PARTICIPANT_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF participant_question_count >= 10 THEN
    RAISE EXCEPTION 'ARSNOVA_QA_PARTICIPANT_LIMIT' USING ERRCODE = 'P0001';
  END IF;
  IF session_row."qaQuestionCount" >= 25000 THEN
    RAISE EXCEPTION 'ARSNOVA_QA_SESSION_LIMIT' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

-- Bei INSERT prüft der Limit-Trigger bereits den Q&A-Beitragszeitraum.
CREATE OR REPLACE TRIGGER "QaQuestion_guard_active_session"
BEFORE UPDATE ON "QaQuestion"
FOR EACH ROW
EXECUTE FUNCTION arsnova_guard_qa_question_write();

CREATE OR REPLACE FUNCTION arsnova_create_qa_question(
  p_session_id TEXT,
  p_participant_id TEXT,
  p_text TEXT,
  p_idempotency_hash CHAR(64),
  p_nlp_status "QaNlpStatus"
)
RETURNS TABLE (
  "id" TEXT,
  "text" TEXT,
  "upvoteCount" INTEGER,
  "status" "QaQuestionStatus",
  "createdAt" TIMESTAMP(3),
  "replayed" BOOLEAN,
  "participantQuestionCount" INTEGER,
  "sessionQuestionCount" INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  inserted_question "QaQuestion"%ROWTYPE;
  moderation_on BOOLEAN;
  database_now TIMESTAMP(3) := timezone('UTC', clock_timestamp());
BEGIN
  -- Erst lesend nach einem verbuchten Submit suchen. Nach Erwerb der Sperre
  -- erneut lesen, damit ein paralleler Retry denselben Beitrag erhält.
  FOR lookup IN 1..2 LOOP
    RETURN QUERY SELECT
      question."id",
      question."text",
      question."upvoteCount",
      question."status",
      question."createdAt",
      TRUE,
      (
        SELECT COUNT(*)::INTEGER
        FROM "QaQuestion" AS own
        WHERE own."sessionId" = question."sessionId"
          AND own."participantId" = question."participantId"
      ),
      session."qaQuestionCount"
    FROM "QaQuestion" AS question
    JOIN "Session" AS session ON session."id" = question."sessionId"
    WHERE question."sessionId" = p_session_id
      AND question."participantId" = p_participant_id
      AND question."submitIdempotencyKeyHash" = p_idempotency_hash;

    IF FOUND THEN
      RETURN;
    END IF;

    IF lookup = 1 THEN
      SELECT session."qaModerationMode" OR session."moderationMode"
      INTO moderation_on
      FROM "Session" AS session
      WHERE session."id" = p_session_id
      FOR NO KEY UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'ARSNOVA_SESSION_NOT_FOUND' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END LOOP;

  INSERT INTO "QaQuestion" (
    "id",
    "text",
    "status",
    "sessionId",
    "participantId",
    "submitIdempotencyKeyHash",
    "nlpStatus",
    "createdAt",
    "updatedAt"
  )
  VALUES (
    gen_random_uuid()::TEXT,
    p_text,
    CASE WHEN moderation_on THEN 'PENDING' ELSE 'ACTIVE' END::"QaQuestionStatus",
    p_session_id,
    p_participant_id,
    p_idempotency_hash,
    p_nlp_status,
    database_now,
    database_now
  )
  RETURNING * INTO inserted_question;

  -- Zu diesem Zeitpunkt sind Frage, Rankingrevision und Zähler fortgeschrieben.
  RETURN QUERY SELECT
    inserted_question."id",
    inserted_question."text",
    inserted_question."upvoteCount",
    inserted_question."status",
    inserted_question."createdAt",
    FALSE,
    (
      SELECT COUNT(*)::INTEGER
      FROM "QaQuestion" AS own
      WHERE own."sessionId" = p_session_id
        AND own."participantId" = p_participant_id
    ),
    session."qaQuestionCount"
  FROM "Session" AS session
  WHERE session."id" = p_session_id;
END;
$$;

COMMIT;
