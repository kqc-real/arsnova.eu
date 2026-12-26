-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "quizRunContract" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "quizRunId" TEXT,
ADD COLUMN     "quizRunSequence" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Vote" ADD COLUMN     "quizRunId" TEXT;

-- CreateTable
CREATE TABLE "QuizRun" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "quizId" TEXT NOT NULL,
    "questionIds" TEXT[],
    "origin" TEXT NOT NULL,
    "pacingMode" TEXT NOT NULL DEFAULT 'SYNC',
    "feedbackMode" TEXT NOT NULL DEFAULT 'HOST',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "questionProgress" JSONB,
    "awardState" TEXT NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "QuizRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizRunParticipant" (
    "sessionId" TEXT NOT NULL,
    "quizRunId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "teamId" TEXT,
    "teamName" TEXT,
    "teamColor" TEXT,

    CONSTRAINT "QuizRunParticipant_pkey" PRIMARY KEY ("quizRunId","participantId")
);

-- CreateTable
CREATE TABLE "QuizRunControl" (
    "id" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "replicas" TEXT[],

    CONSTRAINT "QuizRunControl_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QuizRun_quizId_endedAt_id_idx" ON "QuizRun"("quizId", "endedAt", "id");

-- CreateIndex
CREATE INDEX "QuizRun_endedAt_id_idx" ON "QuizRun"("endedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "QuizRun_sessionId_id_key" ON "QuizRun"("sessionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "QuizRun_sessionId_sequence_key" ON "QuizRun"("sessionId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "QuizRun_sessionId_quizId_key" ON "QuizRun"("sessionId", "quizId");

-- CreateIndex
CREATE INDEX "QuizRunParticipant_sessionId_quizRunId_idx" ON "QuizRunParticipant"("sessionId", "quizRunId");

-- CreateIndex
CREATE INDEX "QuizRunParticipant_sessionId_participantId_idx" ON "QuizRunParticipant"("sessionId", "participantId");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_sessionId_id_key" ON "Participant"("sessionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Session_quizRunId_key" ON "Session"("quizRunId");

-- CreateIndex
CREATE UNIQUE INDEX "Vote_quizRunId_participantId_questionId_round_key" ON "Vote"("quizRunId", "participantId", "questionId", "round");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_quizRunId_fkey" FOREIGN KEY ("quizRunId") REFERENCES "QuizRun"("id") ON DELETE NO ACTION ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED;

-- AddForeignKey
ALTER TABLE "QuizRun" ADD CONSTRAINT "QuizRun_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizRun" ADD CONSTRAINT "QuizRun_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizRunParticipant" ADD CONSTRAINT "QuizRunParticipant_sessionId_quizRunId_fkey" FOREIGN KEY ("sessionId", "quizRunId") REFERENCES "QuizRun"("sessionId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "QuizRunParticipant" ADD CONSTRAINT "QuizRunParticipant_sessionId_participantId_fkey" FOREIGN KEY ("sessionId", "participantId") REFERENCES "Participant"("sessionId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_quizRunId_participantId_fkey" FOREIGN KEY ("quizRunId", "participantId") REFERENCES "QuizRunParticipant"("quizRunId", "participantId") ON DELETE CASCADE ON UPDATE NO ACTION;

-- The compatible cohort is opt-in even on test systems. No production assignment.
CREATE FUNCTION arsnova_run_contract() RETURNS int LANGUAGE plpgsql AS $$
DECLARE expected text[]; actual text[];
BEGIN
  IF current_database() <> 'phase0a' OR current_user <> 'phase0a_app'
     OR current_setting('application_name') !~ '^arsnova-run-v1:[0-9]+$'
     OR NOT row_security_active('"Session"'::regclass) THEN RETURN 0; END IF;
  SELECT replicas INTO expected FROM "QuizRunControl" WHERE id=1 AND enabled FOR SHARE;
  IF expected IS NULL OR cardinality(expected)<2 THEN RETURN 0; END IF;
  SELECT array_agg(DISTINCT application_name ORDER BY application_name) INTO actual
    FROM pg_stat_activity WHERE datname=current_database() AND usename=current_user
      AND application_name<>'arsnova-learning-objective-jobs';
  IF actual=expected AND NOT EXISTS (
      SELECT 1 FROM unnest(actual) a WHERE a !~ '^arsnova-run-v1:[0-9]+$'
  ) THEN RETURN 1; END IF;
  RETURN 0;
END
$$;

-- Runs are installed under the same row lock as create/attach, including
-- transitions made by cleanup SQL, and before any team rows can be replaced.
CREATE FUNCTION arsnova_bind_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    NEW."quizRunContract" := arsnova_run_contract();
    NEW."quizRunId" := NULL;
    NEW."quizRunSequence" := 0;
  ELSE
    IF NEW."quizRunContract" IS DISTINCT FROM OLD."quizRunContract"
      OR NEW."quizRunId" IS DISTINCT FROM OLD."quizRunId"
      OR NEW."quizRunSequence" IS DISTINCT FROM OLD."quizRunSequence"
    THEN RAISE EXCEPTION 'ARSNOVA_RUN_BINDING_IMMUTABLE'; END IF;
    IF NEW."quizId" IS NOT DISTINCT FROM OLD."quizId" THEN RETURN NEW; END IF;
  END IF;
  IF NEW."quizRunContract"=1 AND NEW."quizId" IS NOT NULL THEN
    NEW."quizRunId" := gen_random_uuid()::text;
    NEW."quizRunSequence" := NEW."quizRunSequence"+1;
    NEW."questionProgress" := '{}'::jsonb;
    NEW."questionProgressComplete" := true;
    NEW."quizStarted" := false;
    NEW."lastSkippedQuestionId" := NULL;
    NEW."lastQuestionSkippedAt" := NULL;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "Session_run_binding" BEFORE INSERT OR UPDATE OF "quizId","quizRunContract","quizRunId","quizRunSequence"
ON "Session" FOR EACH ROW EXECUTE FUNCTION arsnova_bind_run();

CREATE FUNCTION arsnova_project_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE closing text; fixed_end timestamp; progress jsonb; ids text[];
BEGIN
  IF NEW."quizRunContract"<>1 THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND OLD."quizRunId" IS NOT NULL AND
       (NEW."quizRunId" IS DISTINCT FROM OLD."quizRunId" OR NEW."endedAt" IS NOT NULL) THEN
    closing := OLD."quizRunId";
    fixed_end := COALESCE(OLD."endedAt", NEW."endedAt", LEAST(OLD."expiresAt",timezone('UTC',clock_timestamp())));
    progress := CASE WHEN NEW."quizRunId"=closing THEN NEW."questionProgress" ELSE OLD."questionProgress" END;
    UPDATE "QuizRun" SET "endedAt"=fixed_end, "questionProgress"=progress
      WHERE id=closing AND "endedAt" IS NULL;
    IF FOUND THEN
      UPDATE "QuizRunParticipant" m SET "teamId"=p."teamId","teamName"=t.name,"teamColor"=t.color
        FROM "Participant" p LEFT JOIN "Team" t ON t.id=p."teamId" AND t."sessionId"=p."sessionId"
        WHERE m."quizRunId"=closing AND m."participantId"=p.id AND p."sessionId"=NEW.id;
    END IF;
  END IF;
  IF NEW."quizRunId" IS NOT NULL AND (TG_OP='INSERT' OR OLD."quizRunId" IS DISTINCT FROM NEW."quizRunId") THEN
    SELECT array_agg(id ORDER BY "order",id) INTO ids FROM "Question" WHERE "quizId"=NEW."quizId";
    IF ids IS NULL THEN RAISE EXCEPTION 'ARSNOVA_RUN_EMPTY'; END IF;
    INSERT INTO "QuizRun"(id,"sessionId",sequence,"quizId","questionIds",origin)
    VALUES(NEW."quizRunId",NEW.id,NEW."quizRunSequence",NEW."quizId",ids,'OWN');
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "Session_run_projection" AFTER INSERT OR UPDATE OF "quizId","endedAt",status
ON "Session" FOR EACH ROW EXECUTE FUNCTION arsnova_project_run();

ALTER TABLE "QuizRun" ADD CONSTRAINT "QuizRun_award_state"
  CHECK ("awardState" IN ('OPEN','NONE','ISSUED'));
ALTER TABLE "QuizRunParticipant" ADD CONSTRAINT "QuizRunParticipant_times"
  CHECK (("startedAt" IS NULL OR "startedAt">="joinedAt") AND
         ("completedAt" IS NULL OR ("startedAt" IS NOT NULL AND "completedAt">="startedAt")));

CREATE FUNCTION arsnova_guard_run_vote() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE active_id text; questions text[];
BEGIN
  SELECT "quizRunId" INTO active_id FROM "Session" WHERE id=NEW."sessionId" FOR SHARE;
  IF NEW."quizRunId" IS DISTINCT FROM active_id THEN RAISE EXCEPTION 'ARSNOVA_RUN_MISMATCH'; END IF;
  IF active_id IS NULL THEN RETURN NEW; END IF;
  SELECT r."questionIds" INTO questions FROM "QuizRun" r JOIN "Session" s ON s.id=r."sessionId"
    WHERE r.id=active_id AND r."endedAt" IS NULL AND s."quizId"=r."quizId"
      AND s."currentRound"=NEW.round AND r."questionIds"[s."currentQuestion"+1]=NEW."questionId"
      AND s.status IN ('ACTIVE','RESULTS','DISCUSSION');
  IF NOT FOUND THEN RAISE EXCEPTION 'ARSNOVA_RUN_QUESTION_MISMATCH'; END IF;
  UPDATE "QuizRunParticipant" m SET
    "startedAt"=COALESCE(m."startedAt",GREATEST(m."joinedAt",NEW."votedAt")),
    "completedAt"=COALESCE(m."completedAt", CASE WHEN NOT EXISTS (
      SELECT 1 FROM unnest(questions) q WHERE q<>NEW."questionId" AND NOT EXISTS (
        SELECT 1 FROM "Vote" v WHERE v."quizRunId"=active_id AND v."participantId"=NEW."participantId" AND v."questionId"=q
      )
    ) THEN GREATEST(m."joinedAt",m."startedAt",NEW."votedAt") END)
    WHERE m."quizRunId"=active_id AND m."sessionId"=NEW."sessionId" AND m."participantId"=NEW."participantId";
  IF NOT FOUND THEN RAISE EXCEPTION 'ARSNOVA_RUN_NOT_JOINED'; END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "Vote_verify_run" AFTER INSERT ON "Vote" FOR EACH ROW EXECUTE FUNCTION arsnova_guard_run_vote();
