/**
 * Prisma-Client-Singleton (Story 2.1a, 4.7).
 * Prisma 7: Client-Engine benötigt Driver-Adapter (@prisma/adapter-pg).
 *
 * Expliziter pg.Pool + Query-Serialisierung pro ausgechecktem Client:
 * Prisma holt Relation-Joins in Transaktionen per Promise.all auf einem
 * gepinnten PoolClient; paralleles client.query() ist in pg deprecated
 * und wird in pg@9 zum Fehler.
 */
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { productionRuns, assertPublisherConnection } from './lib/publisherRuntime';
import {
  resolveDatabasePoolConnectionTimeoutMs,
  resolveDatabasePoolMax,
} from './lib/databasePoolConfig';
import { serializeQueriesOnClient } from './lib/serializePgClientQueries';

const connectionString =
  productionRuns?.connectionString ??
  process.env['DATABASE_URL'] ??
  'postgresql://arsnova_user:secretpassword@localhost:5432/arsnova_v3_dev?schema=public';

function createPgPool(): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    ...(productionRuns && {
      application_name: productionRuns.name,
      min: 1,
      onConnect: assertPublisherConnection,
    }),
    ...(process.env['NODE_ENV'] === 'test' && /^\d+$/.test(process.env['PHASE0A_REPLICA'] ?? '')
      ? { application_name: 'arsnova-run-v1:' + process.env['PHASE0A_REPLICA'] }
      : {}),
    max: resolveDatabasePoolMax(),
    connectionTimeoutMillis: resolveDatabasePoolConnectionTimeoutMs(),
  });
  const originalConnect = pool.connect.bind(pool);

  pool.connect = ((
    callback?: (
      err: Error | undefined,
      client: pg.PoolClient | undefined,
      done: (release?: unknown) => void,
    ) => void,
  ) => {
    if (typeof callback === 'function') {
      return originalConnect((err, client, done) => {
        if (client) {
          serializeQueriesOnClient(client);
        }
        callback(err, client, done);
      });
    }

    return originalConnect().then((client) => serializeQueriesOnClient(client));
  }) as typeof pool.connect;

  return pool;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: pg.Pool;
};

export const pgPool = globalForPrisma.pgPool ?? createPgPool();

const adapter = new PrismaPg(pgPool);
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log:
      process.env['PRISMA_LOG_QUERIES'] === '1'
        ? ['query', 'error', 'warn']
        : process.env['NODE_ENV'] === 'development'
          ? ['error', 'warn']
          : [], // Query-Logs nur opt-in; Last-Smokes dürfen den Event-Loop nicht mit 600× Queries füllen
  });

if (process.env['NODE_ENV'] !== 'production') {
  globalForPrisma.prisma = prisma;
  globalForPrisma.pgPool = pgPool;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  await pgPool.end();
  if (process.env['NODE_ENV'] !== 'production') {
    delete globalForPrisma.prisma;
    delete globalForPrisma.pgPool;
  }
}
