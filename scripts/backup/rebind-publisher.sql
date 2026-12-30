-- Nur manuell am isolierten Ersatzziel nach autorisiertem Datenabgleich.
-- Mit psql -X -f und den getrennt verifizierten Variablen aus dem Runbook.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public."QuizRunControl" IN ACCESS EXCLUSIVE MODE;

-- \gset erwartet genau eine Zeile. Bei Abweichung bricht psql vor COMMIT ab.
UPDATE public."QuizRunControl" AS c
   SET "clusterIdentity" = :'target_identity'
  FROM pg_control_system() AS s, pg_database AS d
 WHERE c.id = 1 AND c.enabled IS FALSE
   AND c."clusterIdentity" = :'source_identity'
   AND c."clusterIdentity" <> :'target_identity'
   AND d.datname = current_database()
   AND (s.system_identifier::text || ':' || d.oid::text) = :'target_identity'
RETURNING c.id AS rebound_id
\gset
COMMIT;
