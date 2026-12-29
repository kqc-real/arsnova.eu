import type { ClientBase } from 'pg';

// Die lokale Testfreigabe und der Betriebsweg dürfen nie ineinander übergehen.
export function publisherRuntime(env: NodeJS.ProcessEnv) {
  if (env['NODE_ENV'] !== 'production' || env['PUBLISHER_RUNS_ENABLED'] !== 'true') return null;
  const replica = env['PUBLISHER_RUN_REPLICA'];
  const connectionString = env['PUBLISHER_RUNS_DATABASE_URL'];
  if (
    !replica ||
    !/^[123]$/.test(replica) ||
    !connectionString ||
    env['PHASE0A_REPLICA'] ||
    env['PUBLISHER_RESULT_SWEEP'] ||
    new URL(connectionString).username !== 'arsnova_publisher_app'
  ) {
    throw new Error('Invalid publisher runtime configuration');
  }
  return { name: 'arsnova-publisher-v1:' + replica, connectionString };
}

export const productionRuns = publisherRuntime(process.env);

export async function assertPublisherConnection(client: ClientBase) {
  const { rows } = await client.query<{ ready: boolean }>(`
    SELECT current_user = 'arsnova_publisher_app' AND session_user = current_user
      AND row_security_active('public."Session"'::regclass)
      AND row_security_active('public."PublisherProfile"'::regclass)
      AND public.arsnova_publisher_ready() AS ready`);
  if (rows[0]?.ready !== true) throw new Error('Publisher database unavailable');
}
