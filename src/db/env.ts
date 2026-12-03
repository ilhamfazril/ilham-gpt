import type { PoolConfig } from 'pg';

export interface DatabaseEnvSource {
  [key: string]: string | undefined;
  DATABASE_URL?: string;
  POSTGRES_URL?: string;
  POSTGRES_PRISMA_URL?: string;
  STORAGE_DATABASE_URL?: string;
  STORAGE_POSTGRES_URL?: string;
  STORAGE_POSTGRES_PRISMA_URL?: string;
  NEON_DATABASE_URL?: string;
  SQL_HOST?: string;
  SQL_USER?: string;
  SQL_PASSWORD?: string;
  SQL_DB_NAME?: string;
  PGHOST?: string;
  PGUSER?: string;
  PGPASSWORD?: string;
  PGDATABASE?: string;
  PGSSLMODE?: string;
}

const CONNECTION_STRING_KEYS: ReadonlyArray<keyof DatabaseEnvSource> = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'STORAGE_DATABASE_URL',
  'STORAGE_POSTGRES_URL',
  'STORAGE_POSTGRES_PRISMA_URL',
  'NEON_DATABASE_URL',
];

export function resolveDatabaseConnectionString(env: DatabaseEnvSource): string | undefined {
  for (const key of CONNECTION_STRING_KEYS) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

export function isDatabaseConfiguredFromEnv(env: DatabaseEnvSource): boolean {
  return Boolean(
    resolveDatabaseConnectionString(env) ||
      env.SQL_HOST?.trim() ||
      env.PGHOST?.trim()
  );
}

export function buildPoolConfigFromEnv(env: DatabaseEnvSource): PoolConfig {
  const databaseUrl = resolveDatabaseConnectionString(env);

  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      databaseUrl.includes('sslmode=disable');

    return {
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
    };
  }

  const host = env.SQL_HOST?.trim() || env.PGHOST?.trim();
  const isRemoteHost =
    Boolean(host) &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    env.PGSSLMODE !== 'disable';

  return {
    host,
    user: env.SQL_USER?.trim() || env.PGUSER?.trim(),
    password: env.SQL_PASSWORD || env.PGPASSWORD,
    database: env.SQL_DB_NAME?.trim() || env.PGDATABASE?.trim(),
    ssl: isRemoteHost && env.PGHOST ? { rejectUnauthorized: false } : undefined,
    max: 10,
    connectionTimeoutMillis: 15000,
  };
}
