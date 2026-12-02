import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _schemaReadyPromise: Promise<void> | undefined;
}

function getConnectionString(): string | undefined {
  const url = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  return url || undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getConnectionString() || process.env.SQL_HOST?.trim());
}

function buildPoolConfig(): PoolConfig {
  const databaseUrl = getConnectionString();

  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      databaseUrl.includes('sslmode=disable');

    return {
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 10,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export async function ensureDatabaseSchema(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new Error('Database PostgreSQL belum dikonfigurasi (DATABASE_URL kosong).');
  }

  if (!global._schemaReadyPromise) {
    global._schemaReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "users" (
          "id" serial PRIMARY KEY NOT NULL,
          "uid" text NOT NULL UNIQUE,
          "email" text NOT NULL,
          "display_name" text,
          "photo_url" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "conversations" (
          "id" serial PRIMARY KEY NOT NULL,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" text NOT NULL,
          "mode" text DEFAULT 'chat' NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "messages" (
          "id" serial PRIMARY KEY NOT NULL,
          "conversation_id" integer NOT NULL REFERENCES "conversations"("id") ON DELETE CASCADE,
          "role" text NOT NULL,
          "content" text NOT NULL,
          "sources_json" text,
          "canvas_json" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "datasets" (
          "id" serial PRIMARY KEY NOT NULL,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "conversation_id" integer REFERENCES "conversations"("id") ON DELETE SET NULL,
          "name" text NOT NULL,
          "row_count" integer NOT NULL,
          "columns_json" text NOT NULL,
          "summary_json" text NOT NULL,
          "sample_rows_json" text NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "connectors" (
          "id" serial PRIMARY KEY NOT NULL,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "name" text NOT NULL,
          "type" text NOT NULL,
          "endpoint_url" text NOT NULL,
          "last_status" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE INDEX IF NOT EXISTS "idx_conversations_user_updated"
          ON "conversations" ("user_id", "updated_at" DESC);
        CREATE INDEX IF NOT EXISTS "idx_messages_conversation"
          ON "messages" ("conversation_id", "created_at", "id");
      `);
    })().catch((err) => {
      global._schemaReadyPromise = undefined;
      throw err;
    });
  }

  return global._schemaReadyPromise;
}
