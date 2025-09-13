import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  presenterName: text("presenter_name").notNull(),
  duration: integer("duration").notNull(), // duration in seconds
  hostKey: varchar("host_key").notNull(), // secure key for host-only actions
  isActive: boolean("is_active").default(false),
  startTime: timestamp("start_time"),
  remainingTime: integer("remaining_time"), // current timer state in seconds
  timerRunning: boolean("timer_running").default(false),
  lastUpdatedAt: timestamp("last_updated_at").defaultNow(), // track when timer state was last changed
  userId: varchar("user_id").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => sessions.id).notNull(),
  content: text("content").notNull(),
  sender: text("sender").notNull(), // 'host', 'system'
  type: text("type").notNull(), // 'quick', 'custom', 'system'
  priority: text("priority").default("normal"), // 'normal', 'important', 'urgent'
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertSessionSchema = createInsertSchema(sessions).pick({
  title: true,
  presenterName: true,
  duration: true,
});

export const insertMessageSchema = createInsertSchema(messages).pick({
  sessionId: true,
  content: true,
  sender: true,
  type: true,
  priority: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
