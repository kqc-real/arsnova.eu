import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toWordCloudSemanticSourceId } from '@arsnova/shared-types';
import {
  WORD_CLOUD_ENCODER_MAX_RESPONSE_BYTES,
  embedWithWordCloudEncoder,
  resetWordCloudEncoderClientForTests,
  WordCloudEncoderError,
} from './wordCloudEncoderClient';
import type { WordCloudSemanticConfig } from './wordCloudSemanticConfig';

const snapshotHash = createHash('sha256').update('fixture').digest('hex');

const baseConfig = {
  enabled: true,
  socketPath: '/tmp/missing-encoder.sock',
  inferenceUrl: 'http://127.0.0.1:8790/embed',
  inferenceToken: null,
  timeoutMs: 8000,
  cacheTtlSeconds: 1800,
} as const satisfies WordCloudSemanticConfig;

const request = {
  locale: 'de' as const,
  snapshotHash,
  items: [{ id: toWordCloudSemanticSourceId('q1'), text: 'Kommt Kapitel 4 in die Klausur?' }],
};

describe('wordCloudEncoderClient', () => {
  afterEach(() => {
    resetWordCloudEncoderClientForTests();
  });

  it('laesst 500 e5-small-Vektoren in der HTTP-Antwort zu', () => {
    expect(WORD_CLOUD_ENCODER_MAX_RESPONSE_BYTES).toBeGreaterThanOrEqual(16_777_216);
  });

  it('blockiert SaaS-Hosts auch wenn die URL gesetzt ist', async () => {
    resetWordCloudEncoderClientForTests({
      config: () => ({
        ...baseConfig,
        inferenceUrl: 'https://api.openai.com/v1/embeddings',
      }),
    });

    await expect(embedWithWordCloudEncoder(request)).rejects.toMatchObject({
      code: 'SAAS_BLOCKED',
    });
  });

  it('blockiert oeffentliche HTTP-Ziele auch ohne SaaS-Hostliste', async () => {
    resetWordCloudEncoderClientForTests({
      config: () => ({
        ...baseConfig,
        inferenceUrl: 'https://example.com/embed',
      }),
    });

    await expect(embedWithWordCloudEncoder(request)).rejects.toMatchObject({
      code: 'SAAS_BLOCKED',
    });
  });

  it('weist ueberlange und schemawidrige Antworten zurueck', async () => {
    resetWordCloudEncoderClientForTests({
      config: () => baseConfig,
      fetch: async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ modelId: 'x', modelVersion: 'x', items: [] }),
      }),
    });

    await expect(embedWithWordCloudEncoder(request)).rejects.toBeInstanceOf(WordCloudEncoderError);

    resetWordCloudEncoderClientForTests({
      config: () => baseConfig,
      fetch: async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            modelId: 'intfloat/multilingual-e5-small',
            modelVersion: `intfloat/multilingual-e5-small@${'a'.repeat(12)}`,
            items: [
              {
                id: request.items[0]!.id,
                embedding: [1, 0, 0, 0],
              },
            ],
          }),
      }),
    });

    const result = await embedWithWordCloudEncoder(request);
    expect(result.items).toHaveLength(1);
    expect(result.modelId).toContain('e5-small');
  });

  it('meldet Timeout ohne Rohtext', async () => {
    resetWordCloudEncoderClientForTests({
      config: () => baseConfig,
      fetch: async () => {
        const error = new Error('Aborted');
        error.name = 'TimeoutError';
        throw error;
      },
    });

    await expect(embedWithWordCloudEncoder(request)).rejects.toMatchObject({ code: 'TIMEOUT' });
    try {
      await embedWithWordCloudEncoder(request);
    } catch (error) {
      expect(String(error)).not.toContain('Klausur');
    }
  });

  it('wartet am Unix-Socket vor einem großen Korpus auf die Annahme durch den Encoder', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'wc-'));
    const socketPath = join(directory, 'encoder.sock');
    const corpus = {
      ...request,
      items: Array.from({ length: 500 }, (_, index) => ({
        id: toWordCloudSemanticSourceId(`q${index}`),
        text: 'a'.repeat(1000),
      })),
    };
    let attempts = 0;
    let bodyReceived = 0;
    const server = createServer();
    server.on('checkContinue', (incoming, response) => {
      incoming.on('data', (chunk: Buffer) => (bodyReceived += chunk.length));
      if (++attempts <= 3) {
        response.writeHead(503, { Connection: 'close', 'Content-Length': 0 }).end();
        return;
      }
      response.writeContinue();
      incoming.on('end', () => {
        response.end(
          JSON.stringify({
            modelId: 'intfloat/multilingual-e5-small',
            modelVersion: `intfloat/multilingual-e5-small@${'a'.repeat(12)}`,
            items: corpus.items.map(({ id }) => ({ id, embedding: [1, 0, 0, 0] })),
          }),
        );
      });
    });
    try {
      await once(server.listen(socketPath), 'listening');
      resetWordCloudEncoderClientForTests({
        config: () => ({ ...baseConfig, socketPath, inferenceUrl: null, timeoutMs: 2000 }),
      });
      for (let index = 0; index < 3; index++) {
        await expect(embedWithWordCloudEncoder(corpus)).rejects.toMatchObject({
          code: 'BACKPRESSURE',
        });
      }
      expect(bodyReceived).toBe(0);
      await expect(embedWithWordCloudEncoder(corpus)).resolves.toMatchObject({
        items: expect.arrayContaining([expect.objectContaining({ id: corpus.items[0]!.id })]),
      });
      expect(attempts).toBe(4);
      expect(bodyReceived).toBe(Buffer.byteLength(JSON.stringify(corpus)));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    }
  });
});
