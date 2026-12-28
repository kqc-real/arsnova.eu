-- Bis zu dieser Migration stammen Live-Kopien ausschließlich aus freien Uploads.
ALTER TABLE "Quiz" ADD COLUMN origin TEXT NOT NULL DEFAULT 'OWN',
  ADD COLUMN "publisherBinding" JSONB,
  ADD CONSTRAINT "Quiz_source" CHECK (
    (origin='OWN' AND "publisherBinding" IS NULL) OR
    (origin='PUBLISHER' AND "historyScopeId" IS NOT NULL AND "publisherBinding" IS NOT NULL
      AND jsonb_typeof("publisherBinding")='object' AND "publisherBinding" ?& ARRAY[
        'publishedVersionId','quizId','workspaceId','profileVersion','policyRevision','rules','options','revision','adjustments','mode']));
ALTER TABLE "QuizRun" ADD COLUMN "publisherBinding" JSONB;
CREATE TABLE "PublisherLaunchAttempt" (
  "operationId" UUID PRIMARY KEY,
  "proofHash" CHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  consumed BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "PublisherLaunchAttempt_expiresAt_idx" ON "PublisherLaunchAttempt"("expiresAt");

-- Kein Fremdschlüssel zum löschbaren Original. Der Lauf behält seinen Stand.
CREATE FUNCTION arsnova_guard_publisher_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.origin='PUBLISHER' OR NEW.origin='PUBLISHER' OR
     NEW."publisherBinding" IS DISTINCT FROM OLD."publisherBinding" THEN
    RAISE EXCEPTION 'ARSNOVA_PUBLISHER_BINDING_IMMUTABLE';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "Quiz_source_guard" BEFORE UPDATE OF origin,"publisherBinding","sourceQuizId","historyScopeId"
ON "Quiz" FOR EACH ROW EXECUTE FUNCTION arsnova_guard_publisher_binding();
CREATE TRIGGER "QuizRun_source_guard" BEFORE UPDATE OF origin,"publisherBinding","quizId","sessionId","questionIds"
ON "QuizRun" FOR EACH ROW EXECUTE FUNCTION arsnova_guard_publisher_binding();

-- Behalte die Abschluss- und Teamprojektion aus 0a.4 bei.
CREATE OR REPLACE FUNCTION arsnova_project_run() RETURNS trigger LANGUAGE plpgsql AS $$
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
    INSERT INTO "QuizRun"(id,"sessionId",sequence,"quizId","questionIds",origin,"publisherBinding")
    SELECT NEW."quizRunId",NEW.id,NEW."quizRunSequence",q.id,ids,q.origin,q."publisherBinding"
      FROM "Quiz" q WHERE q.id=NEW."quizId" AND q.origin IN ('OWN','PUBLISHER');
    IF NOT FOUND THEN RAISE EXCEPTION 'ARSNOVA_RUN_ORIGIN_UNKNOWN'; END IF;
  END IF;
  RETURN NEW;
END
$$;
