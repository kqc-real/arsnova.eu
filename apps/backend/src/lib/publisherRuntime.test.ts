import { describe, expect, it } from 'vitest';
import { publisherRuntime, assertPublisherConnection } from './publisherRuntime';

describe('Betriebsfreigabe für Verlagsläufe', () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    PUBLISHER_RUNS_ENABLED: 'true',
    PUBLISHER_RUN_REPLICA: '2',
    PUBLISHER_RUNS_DATABASE_URL: 'postgresql://arsnova_publisher_app@db/publisher',
  };
  it('erfordert eine ausdrückliche Betriebsfreigabe und eine gesonderte Rolle', () => {
    expect(publisherRuntime({ NODE_ENV: 'production' })).toBeNull();
    expect(publisherRuntime({ ...env, PUBLISHER_RUNS_ENABLED: 'false' })).toBeNull();
    expect(publisherRuntime({ ...env, NODE_ENV: 'test' })).toBeNull();
    expect(publisherRuntime(env)?.name).toBe('arsnova-publisher-v1:2');
    for (const bad of [
      { PUBLISHER_RUN_REPLICA: '4' },
      { PHASE0A_REPLICA: '1' },
      { PUBLISHER_RESULT_SWEEP: 'true' },
      { PUBLISHER_RUNS_DATABASE_URL: 'postgresql://postgres@db/publisher' },
    ])
      expect(() => publisherRuntime({ ...env, ...bad })).toThrow();
  });
  it('verweigert Verbindungen ohne bestätigte Zeilensicht und Clusteridentität', async () => {
    const client = (ready: boolean) =>
      ({ query: async () => ({ rows: [{ ready }] }) }) as unknown as Parameters<
        typeof assertPublisherConnection
      >[0];
    await expect(assertPublisherConnection(client(false))).rejects.toThrow();
    await expect(assertPublisherConnection(client(true))).resolves.toBeUndefined();
  });
});
