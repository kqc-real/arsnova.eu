BEGIN;

ALTER TABLE "QaQuestion"
  ADD COLUMN "moderationLabelDeferrals" INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION arsnova_prepare_qa_moderation_label()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" = 'DELETED'
       OR current_setting('arsnova.qa_auto_label_enabled', true) IS DISTINCT FROM 'on' THEN
      RETURN NEW;
    END IF;
    SELECT "qaAutoLabelProfile" INTO NEW."moderationLabelProfile"
    FROM "Session" WHERE "id" = NEW."sessionId";
  ELSIF NEW."text" IS NOT DISTINCT FROM OLD."text" OR OLD."moderationLabelByAuthor" THEN
    RETURN NEW;
  END IF;

  -- Edits invalidate old model results, including during a runtime pause.
  IF NEW."moderationLabelProfile" IS NOT NULL THEN
    NEW."moderationLabelState" := 'PENDING';
    NEW."moderationLabel" := NULL;
    NEW."moderationLabelClaim" := NULL;
    NEW."moderationLabelFailures" := 0;
    NEW."moderationLabelDeferrals" := 0;
    NEW."moderationLabelNextAt" := timezone('UTC', statement_timestamp());
  END IF;
  RETURN NEW;
END;
$$;

-- Keep submission and optional enqueue in one database call. The SET clause
-- scopes the flag to this overload and restores it before the connection is reused.
CREATE FUNCTION arsnova_create_qa_question(
  p_session_id TEXT,
  p_participant_id TEXT,
  p_text TEXT,
  p_idempotency_hash CHAR(64),
  p_nlp_status "QaNlpStatus",
  p_auto_label_enabled BOOLEAN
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
SET arsnova.qa_auto_label_enabled TO 'off'
AS $$
BEGIN
  IF p_auto_label_enabled THEN
    PERFORM set_config('arsnova.qa_auto_label_enabled', 'on', true);
  END IF;
  RETURN QUERY SELECT * FROM arsnova_create_qa_question(
    p_session_id, p_participant_id, p_text, p_idempotency_hash, p_nlp_status
  );
END;
$$;

CREATE OR REPLACE FUNCTION arsnova_enforce_session_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  database_now TIMESTAMP(3) := timezone('UTC', clock_timestamp());
  old_without_operator JSONB;
  new_without_operator JSONB;
  qa_or_channel_changed BOOLEAN;
  operational_after_end TEXT[] := ARRAY[
    'nextParticipantNumber',
    'firstParticipantJoinedAt',
    'participantRevision',
    'qaQuestionCount',
    'qaQuestionPeakCount',
    'qaQuestionPeakReachedAt',
    'qaQuestionsAcceptedTotal',
    'qaRankingRevision',
    'qaModerationMode',
    'qaTitle'
  ];
  closable_after_end TEXT[] := ARRAY[
    'qaOpen',
    'quickFeedbackOpen',
    'hostEnded',
    'sessionLifecycleRevision'
  ];
  channel_close_only BOOLEAN;
  host_end_only BOOLEAN;
BEGIN
  IF NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'ARSNOVA_SESSION_CREATED_AT_IMMUTABLE'
      USING ERRCODE = 'P0001';
  END IF;

  IF OLD."firstParticipantJoinedAt" IS NOT NULL
    AND NEW."firstParticipantJoinedAt" IS DISTINCT FROM OLD."firstParticipantJoinedAt"
  THEN
    RAISE EXCEPTION 'ARSNOVA_FIRST_PARTICIPANT_JOIN_IMMUTABLE'
      USING ERRCODE = 'P0001';
  END IF;

  IF NEW."learningContextRevision" = OLD."learningContextRevision" + 1
    AND NEW."learningContextConfigured" = TRUE
    AND COALESCE(OLD."endedAt", OLD."expiresAt") + INTERVAL '14 days' > database_now
    AND (
      to_jsonb(NEW) - ARRAY['learningContextRevision', 'learningContextConfigured']::TEXT[]
    ) IS NOT DISTINCT FROM (
      to_jsonb(OLD) - ARRAY['learningContextRevision', 'learningContextConfigured']::TEXT[]
    )
    AND EXISTS (
      SELECT 1
      FROM "SessionLearningObjective" AS objective
      INNER JOIN "SessionLearningObjectiveReference" AS reference
        ON reference."objectiveRowId" = objective.id
      WHERE objective."sessionId" = NEW.id
        AND objective."confirmationState" = 'NEEDS_REVIEW'
        AND objective."needsReviewReason" = 'SOURCE_REFERENCE_REMOVED'
        AND reference."unresolvedReason" = 'SOURCE_REMOVED'
    )
  THEN
    RETURN NEW;
  END IF;

  old_without_operator :=
    to_jsonb(OLD) - ARRAY[
      'legalHoldUntil',
      'legalHoldReason',
      'legalHoldSetAt',
      'hostCredentialVersion',
      'hostSupportId'
    ]::TEXT[];
  new_without_operator :=
    to_jsonb(NEW) - ARRAY[
      'legalHoldUntil',
      'legalHoldReason',
      'legalHoldSetAt',
      'hostCredentialVersion',
      'hostSupportId'
    ]::TEXT[];
  qa_or_channel_changed :=
    NEW."preferredChannel" IS DISTINCT FROM OLD."preferredChannel"
    OR NEW."qaEnabled" IS DISTINCT FROM OLD."qaEnabled"
    OR NEW."qaOpen" IS DISTINCT FROM OLD."qaOpen"
    OR NEW."qaClosesAt" IS DISTINCT FROM OLD."qaClosesAt"
    OR NEW."qaTitle" IS DISTINCT FROM OLD."qaTitle"
    OR NEW."qaModerationMode" IS DISTINCT FROM OLD."qaModerationMode";
  channel_close_only :=
    (NEW."qaOpen" IS NOT DISTINCT FROM OLD."qaOpen"
      OR (OLD."qaOpen" IS TRUE AND NEW."qaOpen" IS FALSE))
    AND (NEW."quickFeedbackOpen" IS NOT DISTINCT FROM OLD."quickFeedbackOpen"
      OR (OLD."quickFeedbackOpen" IS TRUE AND NEW."quickFeedbackOpen" IS FALSE));
  host_end_only :=
    NEW."hostEnded" IS NOT DISTINCT FROM OLD."hostEnded"
    OR (OLD."hostEnded" IS NOT TRUE AND NEW."hostEnded" IS TRUE);

  IF OLD."endedAt" IS NOT NULL THEN
    -- Accepted contributions can finish labeling after Q&A closes, within
    -- the session lifetime. Settings and catalog writes require open Q&A.
    IF database_now < OLD."expiresAt" THEN
      operational_after_end := array_append(operational_after_end, 'qaLabelRevision');
    END IF;
    IF arsnova_session_qa_channel_joinable(OLD) THEN
      operational_after_end := operational_after_end || ARRAY[
        'qaAutoLabelProfile',
        'qaLabelCatalogProfile',
        'qaManualLabelsDisabled',
        'qaCustomLabels'
      ];
    END IF;

    IF NEW."endedAt" IS NULL THEN
      IF database_now >= OLD."expiresAt"
        OR NEW."status" = 'FINISHED'
        OR NOT (
          arsnova_session_qa_channel_joinable(OLD)
          OR OLD."qaClosesAt" IS NULL
        )
      THEN
        RAISE EXCEPTION 'ARSNOVA_SESSION_ENDED'
          USING ERRCODE = 'P0001';
      END IF;
      NEW."hostEnded" := FALSE;
      NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
      RETURN NEW;
    END IF;
    IF (new_without_operator - operational_after_end - closable_after_end)
         IS DISTINCT FROM (old_without_operator - operational_after_end - closable_after_end)
      OR NOT channel_close_only
      OR NOT host_end_only
    THEN
      RAISE EXCEPTION 'ARSNOVA_SESSION_ENDED'
        USING ERRCODE = 'P0001';
    END IF;
    IF NEW."qaOpen" IS DISTINCT FROM OLD."qaOpen"
      OR NEW."quickFeedbackOpen" IS DISTINCT FROM OLD."quickFeedbackOpen"
      OR NEW."hostEnded" IS DISTINCT FROM OLD."hostEnded"
    THEN
      NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
    END IF;
    RETURN NEW;
  END IF;

  IF database_now >= OLD."expiresAt" THEN
    IF NEW."status" = 'FINISHED' OR NEW."endedAt" IS NOT NULL THEN
      NEW."status" := 'FINISHED';
      NEW."endedAt" := OLD."expiresAt";
      NEW."statusChangedAt" := OLD."expiresAt";
      NEW."currentQuestion" := NULL;
      NEW."currentRound" := 1;
      NEW."activeQuestionStartedAt" := NULL;
      NEW."pausedFromStatus" := NULL;
      NEW."lastSkippedQuestionId" := NULL;
      NEW."lastQuestionSkippedAt" := NULL;
      NEW."expiresAt" := OLD."expiresAt";
      NEW."startedAt" := OLD."startedAt";
      NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
      RETURN NEW;
    END IF;

    IF new_without_operator IS DISTINCT FROM old_without_operator THEN
      RAISE EXCEPTION 'ARSNOVA_SESSION_EXPIRED'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."status" = 'FINISHED' OR NEW."endedAt" IS NOT NULL THEN
    NEW."status" := 'FINISHED';
    NEW."endedAt" := database_now;
    NEW."statusChangedAt" := database_now;
    NEW."currentQuestion" := NULL;
    NEW."currentRound" := 1;
    NEW."activeQuestionStartedAt" := NULL;
    NEW."pausedFromStatus" := NULL;
    NEW."lastSkippedQuestionId" := NULL;
    NEW."lastQuestionSkippedAt" := NULL;
    NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
    RETURN NEW;
  END IF;

  IF NEW."expiresAt" IS DISTINCT FROM OLD."expiresAt" THEN
    IF NEW."expiresAt" <= database_now THEN
      RAISE EXCEPTION 'ARSNOVA_SESSION_EXPIRATION_NOT_IN_FUTURE'
        USING ERRCODE = 'P0001';
    END IF;
    NEW."startedAt" := GREATEST(
      NEW."createdAt",
      NEW."expiresAt" - INTERVAL '24 hours'
    );
    NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
  ELSIF qa_or_channel_changed THEN
    IF NEW."sessionLifecycleRevision" = OLD."sessionLifecycleRevision" THEN
      NEW."sessionLifecycleRevision" := OLD."sessionLifecycleRevision" + 1;
    ELSIF NEW."sessionLifecycleRevision" <> OLD."sessionLifecycleRevision" + 1 THEN
      RAISE EXCEPTION 'ARSNOVA_SESSION_CHANNEL_REVISION_REQUIRED'
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF NEW."startedAt" IS DISTINCT FROM OLD."startedAt"
    OR NEW."sessionLifecycleRevision" IS DISTINCT FROM OLD."sessionLifecycleRevision"
  THEN
    RAISE EXCEPTION 'ARSNOVA_SESSION_LIFECYCLE_IMMUTABLE'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION arsnova_guard_qa_question_write()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  session_row "Session"%ROWTYPE;
  label_job_fields TEXT[] := ARRAY[
    'moderationLabelState', 'moderationLabel', 'moderationLabelClaim',
    'moderationLabelNextAt', 'moderationLabelFailures', 'moderationLabelDeferrals',
    'updatedAt'
  ];
BEGIN
  SELECT *
  INTO session_row
  FROM "Session"
  WHERE "id" = NEW."sessionId";

  IF FOUND AND arsnova_session_qa_channel_joinable(session_row) THEN
    RETURN NEW;
  END IF;

  -- Finishing an already accepted automatic job is allowed until expiry.
  -- Manual choices, text, and other post fields remain under the existing guard.
  IF FOUND AND TG_OP = 'UPDATE'
    AND OLD."moderationLabelState" = 'PENDING'
    AND OLD."moderationLabelByAuthor" IS FALSE
    AND OLD."status" <> 'DELETED'
    AND timezone('UTC', clock_timestamp()) < session_row."expiresAt"
    AND (to_jsonb(NEW) - label_job_fields) = (to_jsonb(OLD) - label_job_fields)
  THEN
    RETURN NEW;
  END IF;

  PERFORM arsnova_assert_session_active_for_write(NEW."sessionId");
  RETURN NEW;
END;
$$;

COMMIT;
