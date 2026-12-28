-- Only in the disposable phase0a cluster, never in an application migration.
DO $$
BEGIN
 IF current_database()<>'phase0a' THEN RAISE EXCEPTION 'expected disposable phase0a'; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='phase0a_app') THEN
   CREATE ROLE phase0a_app LOGIN NOSUPERUSER NOBYPASSRLS;
 END IF;
END $$;
GRANT USAGE ON SCHEMA public TO phase0a_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO phase0a_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO phase0a_app;
REVOKE INSERT,UPDATE,DELETE ON "QuizRunControl" FROM phase0a_app;
GRANT UPDATE (id) ON "QuizRunControl" TO phase0a_app;
-- A restored cluster must first prove its identity against the independent source.
-- This function only exposes a boolean. Neither an app restart nor changing the
-- cohort switch rewrites the identity captured in the backup.
CREATE OR REPLACE FUNCTION phase0a_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path = pg_catalog, public AS $$
 SELECT EXISTS (SELECT FROM public."QuizRunControl" c, pg_control_system() s
      WHERE c.id=1 AND c."clusterIdentity"=s.system_identifier::text)
$$;
CREATE OR REPLACE FUNCTION phase0a_maintenance() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT coalesce(current_setting('arsnova.run_maintenance',true)='on', false)
$$;
CREATE OR REPLACE FUNCTION phase0a_visible(sid text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path = pg_catalog, public AS $$
 SELECT public.phase0a_maintenance() OR (public.phase0a_ready() AND (sid IS NULL OR EXISTS(
   SELECT FROM public."Session" s WHERE s.id=sid AND s."accessRevokedAt" IS NULL AND
   (s."quizRunContract"=0 OR current_setting('application_name') ~ '^arsnova-run-v1:[0-9]+$'))))
$$;
CREATE OR REPLACE FUNCTION phase0a_quiz_visible(qid text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path = pg_catalog, public AS $$
 SELECT public.phase0a_maintenance() OR (public.phase0a_ready() AND NOT EXISTS (
   SELECT FROM public."QuizRun" r WHERE r."quizId"=qid
     AND NOT public.phase0a_visible(r."sessionId")))
$$;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phase0a_room ON "Session";
CREATE POLICY phase0a_room ON "Session" TO phase0a_app USING (
  (SELECT phase0a_maintenance()) OR ((SELECT phase0a_ready()) AND "accessRevokedAt" IS NULL AND
  ("quizRunContract"=0 OR current_setting('application_name') ~ '^arsnova-run-v1:[0-9]+$')));
ALTER TABLE "Quiz" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phase0a_quiz ON "Quiz";
CREATE POLICY phase0a_quiz ON "Quiz" TO phase0a_app USING (phase0a_quiz_visible(id));
DO $$
DECLARE table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['Participant','Vote','Team','SessionFeedback','QaQuestion',
    'HostCredential','SessionQuizAttachReplay','QuizRun','QuizRunParticipant','FreeQuizStartReplay',
    'BonusToken','ParticipantJoinReplay','HostAdminHandoff','HostCredentialExchange',
    'SessionLearningObjective','HiddenWordCloudEntry'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('DROP POLICY IF EXISTS phase0a_child ON %I',table_name);
    -- Use the room policy above once per statement. A nested-loop join
    -- must not reread the control file for every candidate participant pair.
    -- Preserve the maintenance and nullable-FK cases of phase0a_visible.
    EXECUTE format('CREATE POLICY phase0a_child ON %I TO phase0a_app USING (
      (SELECT public.phase0a_maintenance()) OR
      ("sessionId" IS NULL AND (SELECT public.phase0a_ready())) OR
      "sessionId" IN (SELECT id FROM public."Session")
    )',table_name);
 END LOOP;
END $$;
-- Die gesicherte Instanz darf auch keine veralteten Redaktionsrechte liefern.
DO $$
DECLARE t text;
BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'Publisher%' LOOP
   EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('DROP POLICY IF EXISTS phase0a_publisher ON %I',t);
   EXECUTE format('CREATE POLICY phase0a_publisher ON %I TO phase0a_app USING ((SELECT public.phase0a_ready()))',t);
 END LOOP;
END $$;
-- Remove the current pointer only on an irrevocably quarantined room. All
-- ordinary changes continue to use the immutable binding trigger.
CREATE OR REPLACE FUNCTION phase0a_detach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF phase0a_maintenance() AND OLD."accessRevokedAt" IS NOT NULL AND OLD."hostEnded" AND NEW."quizId" IS NULL THEN
   NEW."quizRunId":=NULL;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS "Session_zzdetach" ON "Session";
CREATE TRIGGER "Session_zzdetach" BEFORE UPDATE OF "quizId" ON "Session" FOR EACH ROW EXECUTE FUNCTION phase0a_detach();
INSERT INTO "QuizRunControl"(id,enabled,replicas,"clusterIdentity")
SELECT 1,false,ARRAY['arsnova-run-v1:1','arsnova-run-v1:2'],system_identifier::text FROM pg_control_system()
ON CONFLICT(id) DO UPDATE SET enabled=false,replicas=excluded.replicas;
-- Ordinary writes retain the existing guards. Administrative redaction after
-- irrevocable quarantine cannot restart a session or change its deadline.
CREATE OR REPLACE TRIGGER "Session_enforce_lifecycle" BEFORE UPDATE ON "Session"
 FOR EACH ROW WHEN (NOT (
   (OLD."quizRunContract"=1 AND OLD."endedAt" IS NOT NULL AND NEW."questionProgress" IS NULL
    AND (to_jsonb(OLD)-'questionProgress')=(to_jsonb(NEW)-'questionProgress')) OR
   phase0a_maintenance() AND OLD."quizRunContract"=1 AND NEW."accessRevokedAt" IS NOT NULL
   AND OLD."endedAt" IS NOT NULL AND NEW."endedAt" IS NOT DISTINCT FROM OLD."endedAt"
   AND NEW."expiresAt"=OLD."expiresAt" AND NEW."createdAt"=OLD."createdAt"
   AND NEW.status='FINISHED' AND NEW."hostEnded" AND NOT NEW."qaOpen" AND NOT NEW."quickFeedbackOpen"
 )) EXECUTE FUNCTION arsnova_enforce_session_lifecycle();
CREATE OR REPLACE FUNCTION phase0a_redacting(id text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT phase0a_maintenance() AND EXISTS(SELECT FROM "Session" s WHERE s.id=$1 AND
   s."quizRunContract"=1 AND s."accessRevokedAt" IS NOT NULL AND s."hostEnded")
$$;
CREATE OR REPLACE TRIGGER "Participant_guard_active_session" BEFORE INSERT OR UPDATE ON "Participant"
 FOR EACH ROW WHEN (NOT phase0a_redacting(NEW."sessionId")) EXECUTE FUNCTION arsnova_guard_participant_write();
