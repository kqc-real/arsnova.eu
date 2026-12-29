-- Einmalig je freigegebener Verlagsdatenbank nach der additiven Migration.
-- Als Eigentümer mit Zugriff auf pg_control_system(), niemals beim App-Start.
-- Die eingeschränkte Anmeldung muss der Betrieb getrennt bereitstellen.
BEGIN;
SET LOCAL search_path = pg_catalog, public;
DO $$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='arsnova_publisher_app'
      AND rolcanlogin AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
    OR EXISTS (SELECT FROM pg_auth_members WHERE member='arsnova_publisher_app'::regrole)
    OR EXISTS (SELECT FROM pg_class WHERE relowner='arsnova_publisher_app'::regrole)
    OR has_schema_privilege('arsnova_publisher_app','public','CREATE')
    OR current_database()='phase0a' THEN
   RAISE EXCEPTION 'Invalid publisher role or database';
 END IF;
END $$;

-- Neuanlage absichtlich ohne UPSERT. Ein Restore darf die Identität nicht überschreiben.
INSERT INTO public."QuizRunControl"(id,enabled,replicas,"clusterIdentity")
SELECT 1,false,ARRAY['arsnova-publisher-v1:1','arsnova-publisher-v1:2'],
       system_identifier::text || ':' || d.oid::text
FROM pg_control_system(), pg_database d WHERE d.datname=current_database();

GRANT USAGE ON SCHEMA public TO arsnova_publisher_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO arsnova_publisher_app;
DO $$
DECLARE t text;
BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public'
   AND tablename NOT IN ('QuizRunControl','_prisma_migrations') LOOP
   EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO arsnova_publisher_app',t);
 END LOOP;
END $$;
REVOKE ALL ON public."QuizRunControl" FROM arsnova_publisher_app;
GRANT SELECT, UPDATE(id) ON public."QuizRunControl" TO arsnova_publisher_app;

CREATE FUNCTION public.arsnova_publisher_ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path = pg_catalog, public AS $$
 SELECT session_user='arsnova_publisher_app' AND EXISTS (
   SELECT FROM public."QuizRunControl" c, pg_control_system() s, pg_database d
   WHERE d.datname=current_database() AND c.id=1
     AND c."clusterIdentity"=s.system_identifier::text || ':' || d.oid::text
     AND current_setting('application_name')=ANY(c.replicas)
     AND current_setting('application_name') ~ '^arsnova-publisher-v1:[123]$')
$$;
CREATE OR REPLACE FUNCTION public.arsnova_run_contract() RETURNS int LANGUAGE plpgsql
 SET search_path = pg_catalog, public AS $$
DECLARE expected text[]; actual text[];
BEGIN
 IF current_user<>'arsnova_publisher_app' OR NOT public.arsnova_publisher_ready()
    OR NOT row_security_active('public."Session"'::regclass) THEN RETURN 0; END IF;
 SELECT replicas INTO expected FROM public."QuizRunControl" WHERE id=1 AND enabled FOR SHARE;
 IF expected IS NULL OR cardinality(expected)<2 OR NOT EXISTS (
   SELECT FROM public."PublisherProfile" WHERE "activeSlot" IS TRUE
 ) THEN RETURN 0; END IF;
 SELECT array_agg(DISTINCT application_name ORDER BY application_name) INTO actual
   FROM pg_stat_activity WHERE datname=current_database() AND usename=current_user;
 IF actual=expected THEN RETURN 1; END IF;
 RETURN 0;
END $$;

CREATE FUNCTION public.arsnova_publisher_maintenance() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.arsnova_publisher_ready() AND coalesce(current_setting('arsnova.run_maintenance',true)='on', false)
$$;
CREATE FUNCTION public.arsnova_publisher_quiz_visible(qid text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path = pg_catalog, public AS $$
 SELECT public.arsnova_publisher_ready() AND (public.arsnova_publisher_maintenance() OR NOT EXISTS (
   SELECT FROM public."QuizRun" r JOIN public."Session" s ON s.id=r."sessionId"
   WHERE r."quizId"=qid AND s."accessRevokedAt" IS NOT NULL))
$$;

ALTER TABLE public."Session" ENABLE ROW LEVEL SECURITY;
CREATE POLICY publisher_room ON public."Session" TO arsnova_publisher_app USING (
 (SELECT public.arsnova_publisher_ready()) AND
 ("accessRevokedAt" IS NULL OR (SELECT public.arsnova_publisher_maintenance())));
ALTER TABLE public."Quiz" ENABLE ROW LEVEL SECURITY;
CREATE POLICY publisher_quiz ON public."Quiz" TO arsnova_publisher_app USING (public.arsnova_publisher_quiz_visible(id));
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['Participant','Vote','Team','SessionFeedback','QaQuestion',
    'HostCredential','SessionQuizAttachReplay','QuizRun','QuizRunParticipant','FreeQuizStartReplay',
    'BonusToken','ParticipantJoinReplay','HostAdminHandoff','HostCredentialExchange',
    'SessionLearningObjective','HiddenWordCloudEntry'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY publisher_child ON public.%I TO arsnova_publisher_app USING (
      (SELECT public.arsnova_publisher_ready()) AND ("sessionId" IS NULL OR
      "sessionId" IN (SELECT id FROM public."Session")))',t);
 END LOOP;
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'Publisher%' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY publisher_access ON public.%I TO arsnova_publisher_app USING
      ((SELECT public.arsnova_publisher_ready()))',t);
 END LOOP;
END $$;

-- Nur endgültig gesperrte Räume dürfen während der Bereinigung entkoppelt werden.
CREATE FUNCTION public.arsnova_publisher_detach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF public.arsnova_publisher_maintenance() AND OLD."accessRevokedAt" IS NOT NULL AND OLD."hostEnded" AND NEW."quizId" IS NULL THEN
   NEW."quizRunId":=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER "Session_zzdetach" BEFORE UPDATE OF "quizId" ON public."Session"
 FOR EACH ROW EXECUTE FUNCTION public.arsnova_publisher_detach();
CREATE OR REPLACE TRIGGER "Session_enforce_lifecycle" BEFORE UPDATE ON public."Session"
 FOR EACH ROW WHEN (NOT (
   (OLD."quizRunContract"=1 AND OLD."endedAt" IS NOT NULL AND NEW."questionProgress" IS NULL
    AND (to_jsonb(OLD)-'questionProgress')=(to_jsonb(NEW)-'questionProgress')) OR
   public.arsnova_publisher_maintenance() AND OLD."quizRunContract"=1 AND NEW."accessRevokedAt" IS NOT NULL
   AND OLD."endedAt" IS NOT NULL AND NEW."endedAt" IS NOT DISTINCT FROM OLD."endedAt"
   AND NEW."expiresAt"=OLD."expiresAt" AND NEW."createdAt"=OLD."createdAt"
   AND NEW.status='FINISHED' AND NEW."hostEnded" AND NOT NEW."qaOpen" AND NOT NEW."quickFeedbackOpen"
 )) EXECUTE FUNCTION public.arsnova_enforce_session_lifecycle();
CREATE FUNCTION public.arsnova_publisher_redacting(id text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.arsnova_publisher_maintenance() AND EXISTS(SELECT FROM public."Session" s WHERE s.id=$1 AND
   s."quizRunContract"=1 AND s."accessRevokedAt" IS NOT NULL AND s."hostEnded")
$$;
CREATE OR REPLACE TRIGGER "Participant_guard_active_session" BEFORE INSERT OR UPDATE ON public."Participant"
 FOR EACH ROW WHEN (NOT public.arsnova_publisher_redacting(NEW."sessionId")) EXECUTE FUNCTION public.arsnova_guard_participant_write();
COMMIT;
