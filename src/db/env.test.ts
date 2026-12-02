import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPoolConfigFromEnv,
  isDatabaseConfiguredFromEnv,
  resolveDatabaseConnectionString,
} from './env';

test('prefers DATABASE_URL over prefixed or secondary keys', () => {
  const url = resolveDatabaseConnectionString({
    DATABASE_URL: 'postgresql://primary-user:pass@ep-1.neon.tech/neondb',
    STORAGE_DATABASE_URL: 'postgresql://storage-user:pass@ep-2.neon.tech/neondb',
  });
  assert.equal(url, 'postgresql://primary-user:pass@ep-1.neon.tech/neondb');
});

test('falls back to STORAGE_DATABASE_URL and STORAGE_POSTGRES_URL when Vercel prefix is STORAGE', () => {
  assert.equal(
    resolveDatabaseConnectionString({
      STORAGE_DATABASE_URL: 'postgresql://user:pass@ep-storage.neon.tech/neondb?sslmode=require',
    }),
    'postgresql://user:pass@ep-storage.neon.tech/neondb?sslmode=require'
  );
  assert.equal(
    resolveDatabaseConnectionString({
      STORAGE_POSTGRES_URL: 'postgresql://user:pass@ep-pg.neon.tech/neondb',
    }),
    'postgresql://user:pass@ep-pg.neon.tech/neondb'
  );
});

test('supports PG* discrete parameters and Cloud SQL SQL_* parameters', () => {
  assert.equal(isDatabaseConfiguredFromEnv({}), false);
  assert.equal(isDatabaseConfiguredFromEnv({ PGHOST: 'ep-abc.ap-southeast-1.aws.neon.tech' }), true);
  assert.equal(isDatabaseConfiguredFromEnv({ SQL_HOST: '127.0.0.1' }), true);

  const pgConfig = buildPoolConfigFromEnv({
    PGHOST: 'ep-abc.ap-southeast-1.aws.neon.tech',
    PGUSER: 'neondb_owner',
    PGPASSWORD: 'secret',
    PGDATABASE: 'neondb',
  });
  assert.equal(pgConfig.host, 'ep-abc.ap-southeast-1.aws.neon.tech');
  assert.equal(pgConfig.user, 'neondb_owner');
  assert.deepEqual(pgConfig.ssl, { rejectUnauthorized: false });
});

test('disables SSL for localhost DATABASE_URL and enables it for remote Neon URLs', () => {
  const localConfig = buildPoolConfigFromEnv({
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/ilhamgpt',
  });
  assert.equal(localConfig.ssl, false);

  const neonConfig = buildPoolConfigFromEnv({
    POSTGRES_URL: 'postgresql://neondb_owner:pass@ep-cool.ap-southeast-1.aws.neon.tech/neondb',
  });
  assert.deepEqual(neonConfig.ssl, { rejectUnauthorized: false });
});
