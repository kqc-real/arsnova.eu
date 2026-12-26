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
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phase0a_room ON "Session";
CREATE POLICY phase0a_room ON "Session" TO phase0a_app
 USING ("quizRunContract"=0 OR current_setting('application_name') ~ '^arsnova-run-v1:[0-9]+$');
ALTER TABLE "Quiz" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phase0a_quiz ON "Quiz";
CREATE POLICY phase0a_quiz ON "Quiz" TO phase0a_app
 USING (current_setting('application_name') ~ '^arsnova-run-v1:[0-9]+$' OR
   NOT EXISTS (SELECT FROM "QuizRun" r WHERE r."quizId"="Quiz".id AND r.origin='OWN'));
DO $$
DECLARE table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['Participant','Vote','Team','SessionFeedback','QaQuestion','HostCredential','SessionQuizAttachReplay'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('DROP POLICY IF EXISTS phase0a_child ON %I',table_name);
    EXECUTE format('CREATE POLICY phase0a_child ON %I TO phase0a_app USING (current_setting(''application_name'') ~ ''^arsnova-run-v1:[0-9]+$'' OR EXISTS (SELECT FROM "Session" s WHERE s.id=%I."sessionId"))',table_name,table_name);
 END LOOP;
END $$;
INSERT INTO "QuizRunControl"(id,enabled,replicas) VALUES (1,false,ARRAY['arsnova-run-v1:1','arsnova-run-v1:2'])
ON CONFLICT(id) DO UPDATE SET enabled=false,replicas=excluded.replicas;
