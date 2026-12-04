import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  mode: text('mode').notNull().default('chat'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  sourcesJson: text('sources_json'),
  canvasJson: text('canvas_json'),
  attachmentJson: text('attachment_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const datasets = pgTable('datasets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  conversationId: integer('conversation_id').references(() => conversations.id, {
    onDelete: 'set null',
  }),
  name: text('name').notNull(),
  rowCount: integer('row_count').notNull(),
  columnsJson: text('columns_json').notNull(),
  summaryJson: text('summary_json').notNull(),
  sampleRowsJson: text('sample_rows_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const connectors = pgTable('connectors', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  endpointUrl: text('endpoint_url').notNull(),
  lastStatus: text('last_status'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deviceSessions = pgTable('device_sessions', {
  id: serial('id').primaryKey(),
  deviceId: text('device_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  deviceType: text('device_type').notNull(),
  osName: text('os_name').notNull(),
  browserName: text('browser_name').notNull(),
  deviceLabel: text('device_label').notNull(),
  userAgent: text('user_agent'),
  city: text('city'),
  country: text('country'),
  timezone: text('timezone'),
  visitCount: integer('visit_count').notNull().default(1),
  messageCount: integer('message_count').notNull().default(0),
  firstSeenAt: timestamp('first_seen_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
});

export const activityEvents = pgTable('activity_events', {
  id: serial('id').primaryKey(),
  deviceId: text('device_id'),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  deviceType: text('device_type'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminSettings = pgTable('admin_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const knowledgeEntries = pgTable('knowledge_entries', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  keywords: text('keywords').notNull().default(''),
  content: text('content').notNull(),
  category: text('category').notNull().default('umum'),
  isActive: boolean('is_active').notNull().default(true),
  isCore: boolean('is_core').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  conversations: many(conversations),
  datasets: many(datasets),
  connectors: many(connectors),
  deviceSessions: many(deviceSessions),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  user: one(users, {
    fields: [conversations.userId],
    references: [users.id],
  }),
  messages: many(messages),
  datasets: many(datasets),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

export const datasetsRelations = relations(datasets, ({ one }) => ({
  user: one(users, {
    fields: [datasets.userId],
    references: [users.id],
  }),
  conversation: one(conversations, {
    fields: [datasets.conversationId],
    references: [conversations.id],
  }),
}));

export const connectorsRelations = relations(connectors, ({ one }) => ({
  user: one(users, {
    fields: [connectors.userId],
    references: [users.id],
  }),
}));

export const deviceSessionsRelations = relations(deviceSessions, ({ one }) => ({
  user: one(users, {
    fields: [deviceSessions.userId],
    references: [users.id],
  }),
}));

