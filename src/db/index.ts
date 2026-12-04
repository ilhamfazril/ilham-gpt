import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import {
  buildPoolConfigFromEnv,
  isDatabaseConfiguredFromEnv,
} from './env.ts';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _drizzleDb: NodePgDatabase<typeof schema> | undefined;
  var _schemaReadyPromise: Promise<void> | undefined;
}

export function isDatabaseConfigured(): boolean {
  return isDatabaseConfiguredFromEnv(process.env);
}

function buildPoolConfig() {
  return buildPoolConfigFromEnv(process.env);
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

export function getDb(): NodePgDatabase<typeof schema> {
  if (!global._drizzleDb) {
    global._drizzleDb = drizzle(createPool(), { schema });
  }
  return global._drizzleDb;
}

export async function ensureDatabaseSchema(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new Error('Database PostgreSQL belum dikonfigurasi (DATABASE_URL kosong).');
  }

  if (!global._schemaReadyPromise) {
    global._schemaReadyPromise = (async () => {
      const pool = createPool();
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
          "attachment_json" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );
        ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "attachment_json" text;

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

        CREATE TABLE IF NOT EXISTS "device_sessions" (
          "id" serial PRIMARY KEY NOT NULL,
          "device_id" text NOT NULL UNIQUE,
          "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
          "device_type" text NOT NULL,
          "os_name" text NOT NULL,
          "browser_name" text NOT NULL,
          "device_label" text NOT NULL,
          "user_agent" text,
          "city" text,
          "country" text,
          "timezone" text,
          "visit_count" integer DEFAULT 1 NOT NULL,
          "message_count" integer DEFAULT 0 NOT NULL,
          "first_seen_at" timestamp DEFAULT now() NOT NULL,
          "last_seen_at" timestamp DEFAULT now() NOT NULL
        );
        ALTER TABLE "device_sessions" ADD COLUMN IF NOT EXISTS "timezone" text;

        CREATE TABLE IF NOT EXISTS "activity_events" (
          "id" serial PRIMARY KEY NOT NULL,
          "device_id" text,
          "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
          "event_type" text NOT NULL,
          "device_type" text,
          "created_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "admin_settings" (
          "id" serial PRIMARY KEY NOT NULL,
          "key" text NOT NULL UNIQUE,
          "value" text NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE TABLE IF NOT EXISTS "knowledge_entries" (
          "id" serial PRIMARY KEY NOT NULL,
          "title" text NOT NULL,
          "keywords" text DEFAULT '' NOT NULL,
          "content" text NOT NULL,
          "category" text DEFAULT 'umum' NOT NULL,
          "is_active" boolean DEFAULT true NOT NULL,
          "is_core" boolean DEFAULT false NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        );

        CREATE INDEX IF NOT EXISTS "idx_conversations_user_updated"
          ON "conversations" ("user_id", "updated_at" DESC);
        CREATE INDEX IF NOT EXISTS "idx_messages_conversation"
          ON "messages" ("conversation_id", "created_at", "id");
        CREATE INDEX IF NOT EXISTS "idx_device_sessions_last_seen"
          ON "device_sessions" ("last_seen_at" DESC);
        CREATE INDEX IF NOT EXISTS "idx_device_sessions_user"
          ON "device_sessions" ("user_id");
        CREATE INDEX IF NOT EXISTS "idx_activity_events_created"
          ON "activity_events" ("created_at" DESC);
        CREATE INDEX IF NOT EXISTS "idx_activity_events_type_created"
          ON "activity_events" ("event_type", "created_at" DESC);
        CREATE INDEX IF NOT EXISTS "idx_knowledge_entries_active"
          ON "knowledge_entries" ("is_active", "is_core" DESC, "updated_at" DESC);
      `);
    })().catch((err) => {
      global._schemaReadyPromise = undefined;
      throw err;
    });
  }

  return global._schemaReadyPromise;
}
