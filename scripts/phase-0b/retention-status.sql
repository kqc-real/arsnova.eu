-- Nur Messzeit und Summen. Eine reine Leserolle mit vollständiger Sicht verwenden.
-- Bei aktiver Zeilenfilterung darf ein leerer Ausschnitt keine Entwarnung auslösen.
WITH tick AS MATERIALIZED (SELECT public.arsnova_result_now() AS t),
backlog AS (
  SELECT t,
         r."endedAt" + CASE r."publisherBinding"#>>'{rules,results,retention}'
           WHEN '24H' THEN interval '24 hours' WHEN 'NONE' THEN interval '0'
         END AS due_at,
         coalesce(r."holdUntil" > t, false) OR coalesce(s."legalHoldUntil" > t, false) AS held,
         r."publisherProjection" IS NOT NULL OR EXISTS (
           SELECT FROM public."HiddenWordCloudEntry" e
           WHERE e."sessionId" = s.id AND e."questionId" = ANY(r."questionIds")
         ) AS projection
  FROM public."QuizRun" r JOIN public."Session" s ON s.id = r."sessionId" CROSS JOIN tick
  WHERE r.origin = 'PUBLISHER' AND r."endedAt" IS NOT NULL AND r."awardState" <> 'PURGED'
)
SELECT CASE WHEN row_security_active('public."QuizRun"'::regclass)
              OR row_security_active('public."Session"'::regclass)
              OR row_security_active('public."HiddenWordCloudEntry"'::regclass)
            THEN NULL
            ELSE json_build_object(
  'measuredAt', floor(extract(epoch FROM statement_timestamp()))::bigint,
  'invalid', count(*) FILTER (WHERE due_at IS NULL),
  'held', count(*) FILTER (WHERE held AND due_at <= t),
  'pending', count(*) FILTER (WHERE NOT held AND due_at <= t),
  'projections', count(*) FILTER (WHERE projection AND due_at <= t),
  'late', count(*) FILTER (WHERE (NOT held OR projection) AND due_at + interval '1 hour' <= t)
) END FROM backlog;
