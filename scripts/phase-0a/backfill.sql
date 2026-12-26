-- Conservative evidence projection only. Never change live contracts or old votes.
DO $$
BEGIN
 IF current_database()<>'phase0a' OR current_user<>'postgres' THEN RAISE EXCEPTION 'expected disposable phase0a'; END IF;
 WITH eligible AS (
   SELECT s.* FROM "Session" s WHERE s."quizRunContract"=0 AND s.status='FINISHED'
      AND s."endedAt" IS NOT NULL AND s."quizId" IS NOT NULL AND s."questionProgressComplete"
      AND s."questionProgress" IS NOT NULL
      AND NOT EXISTS (SELECT FROM "SessionQuizAttachReplay" a WHERE a."sessionId"=s.id)
      AND EXISTS (SELECT FROM "Vote" v WHERE v."sessionId"=s.id)
      AND NOT EXISTS (SELECT FROM "Vote" v JOIN "Question" q ON q.id=v."questionId"
        JOIN "Participant" p ON p.id=v."participantId" WHERE v."sessionId"=s.id AND
        (p."sessionId"<>s.id OR q."quizId"<>s."quizId" OR v."quizRunId" IS NOT NULL
           OR v."votedAt">s."endedAt" OR NOT (s."questionProgress" ? q.id)))
      AND NOT EXISTS (SELECT FROM "QuizRun" r WHERE r."sessionId"=s.id)
   FOR UPDATE
 ), inserted AS (
   INSERT INTO "QuizRun"(id,"sessionId",sequence,"quizId","questionIds",origin,"startedAt","endedAt","questionProgress")
   SELECT gen_random_uuid()::text,id,1,"quizId",
     ARRAY(SELECT q.id FROM "Question" q WHERE q."quizId"=e."quizId" ORDER BY q."order",q.id),
     'LEGACY_EVIDENCE',"createdAt","endedAt","questionProgress" FROM eligible e
   ON CONFLICT DO NOTHING RETURNING *
 )
 INSERT INTO "QuizRunParticipant"("sessionId","quizRunId","participantId","joinedAt","startedAt","completedAt")
 SELECT r."sessionId",r.id,v."participantId",min(v."votedAt"),min(v."votedAt"),
    CASE WHEN count(DISTINCT v."questionId")=cardinality(r."questionIds") THEN max(v."votedAt") END
 FROM inserted r JOIN "Vote" v ON v."sessionId"=r."sessionId"
 GROUP BY r."sessionId",r.id,v."participantId",r."questionIds";
END $$;
