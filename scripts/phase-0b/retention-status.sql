-- Nur Summen. Mit einer Rolle mit vollständiger Sicht und reinem Lesezugriff ausführen.
WITH tick AS MATERIALIZED (SELECT arsnova_result_now() AS t),
backlog AS (
  SELECT t,
         r."endedAt" + CASE r."publisherBinding"#>>'{rules,results,retention}'
           WHEN '24H' THEN interval '24 hours' WHEN 'NONE' THEN interval '0'
         END AS due_at,
         coalesce(r."holdUntil" > t, false) OR coalesce(s."legalHoldUntil" > t, false) AS held,
         r."publisherProjection" IS NOT NULL OR EXISTS (
           SELECT FROM "HiddenWordCloudEntry" e
           WHERE e."sessionId" = s.id AND e."questionId" = ANY(r."questionIds")
         ) AS projection
  FROM "QuizRun" r JOIN "Session" s ON s.id = r."sessionId" CROSS JOIN tick
  WHERE r.origin = 'PUBLISHER' AND r."endedAt" IS NOT NULL AND r."awardState" <> 'PURGED'
)
SELECT json_build_object(
  'invalid', count(*) FILTER (WHERE due_at IS NULL),
  'held', count(*) FILTER (WHERE held AND due_at <= t),
  'pending', count(*) FILTER (WHERE NOT held AND due_at <= t),
  'projections', count(*) FILTER (WHERE projection AND due_at <= t),
  'late', count(*) FILTER (WHERE (NOT held OR projection) AND due_at + interval '1 hour' <= t)
) FROM backlog;
