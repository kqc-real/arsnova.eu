import assert from 'node:assert/strict';

// The current source is quiescent throughout this isolated comparison.
export async function reconcile(instance, restored, checkUnavailable, beforeActivation) {
  const tables = [
    'PublisherWorkspace',
    'PublisherAccount',
    'PublisherMembership',
    'PublisherProfile',
    'PublisherQuiz',
    'PublisherPublication',
    'PublisherLaunchAttempt',
    'PublisherBookLink',
    'QuizRunAudit',
    'Session',
    'QuizRunControl',
    'QuizRun',
    'QuizRunParticipant',
    'Participant',
    'Team',
    'Quiz',
    'Question',
    'AnswerOption',
    'Vote',
    'VoteAnswer',
    'BonusToken',
    'SessionFeedback',
    'QaQuestion',
    'QaUpvote',
    'HiddenWordCloudEntry',
    'QuizLearningObjectiveBundle',
    'QuizLearningObjective',
    'QuizLearningObjectiveReference',
    'SessionLearningObjective',
    'SessionLearningObjectiveReference',
    'HostCredential',
    'HostCredentialExchange',
    'HostAdminHandoff',
    'FreeQuizStartReplay',
    'SessionQuizAttachReplay',
    'ParticipantJoinReplay',
  ];
  const manifest = tables
    .map(
      (t) =>
        `SELECT '${t}' AS rel,encode(sha256(convert_to(coalesce(string_agg(to_jsonb(x)::text,',' ORDER BY to_jsonb(x)::text),''),'UTF8')),'hex') AS digest FROM "${t}" x`,
    )
    .join(' UNION ALL ');
  const expected = instance.sql(manifest);
  assert.notEqual(restored.sql(manifest), expected);
  restored.loadBackup(instance.backup());
  await checkUnavailable();
  assert.equal(instance.sql(manifest), expected);
  assert.equal(restored.sql(manifest), expected);
  const checks = expected
    .split('\n')
    .map((line) => line.split('|'))
    .map(([name, value]) => `('${name}','${value}')`)
    .join(',');
  assert.match(checks, /^[A-Za-z0-9(),' ]+$/);
  beforeActivation();
  const activated = restored.sql(`BEGIN;
 LOCK TABLE ${tables.map((t) => '"' + t + '"').join(',')} IN SHARE ROW EXCLUSIVE MODE;
 UPDATE "QuizRunControl" SET "clusterIdentity"=(SELECT system_identifier::text FROM pg_control_system())
 WHERE id=1 AND NOT phase0a_ready() AND NOT EXISTS ((${manifest}) EXCEPT (VALUES ${checks})) RETURNING 1;
 COMMIT;`);
  assert.equal(activated, '1');
}
