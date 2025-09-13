import { type User, type InsertUser, type Session, type InsertSession, type Message, type InsertMessage, users, sessions, messages } from "@shared/schema";
import { randomUUID } from "crypto";
import { db, pool } from "./db";
import { eq, desc } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";
import createMemoryStore from "memorystore";

declare module "express-session" {
  interface SessionStore extends session.Store {}
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  createSession(session: InsertSession & { userId: string }): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  getSessionWithComputedTime(id: string): Promise<Session | undefined>;
  getActiveSession(): Promise<Session | undefined>; // kept for backward compatibility
  listSessions(): Promise<Session[]>;
  getUserSessions(userId: string): Promise<Session[]>;
  deleteSession(id: string): Promise<boolean>;
  updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined>;
  
  createMessage(message: InsertMessage): Promise<Message>;
  getSessionMessages(sessionId: string): Promise<Message[]>;
  updateMessage(id: string, updates: Partial<Message>): Promise<Message | undefined>;
  
  sessionStore: session.Store;
}

const MemoryStore = createMemoryStore(session);

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private sessions: Map<string, Session>;
  private messages: Map<string, Message>;
  sessionStore: session.Store;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.messages = new Map();
    this.sessionStore = new MemoryStore({
      checkPeriod: 86400000,
    });
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async createSession(insertSession: InsertSession & { userId: string }): Promise<Session> {
    const id = randomUUID();
    const hostKey = randomUUID(); // Generate secure host key
    
    const session: Session = {
      ...insertSession,
      id,
      hostKey,
      isActive: true,
      startTime: null,
      remainingTime: null,
      timerRunning: false,
      lastUpdatedAt: new Date(),
      createdAt: new Date(),
    };
    this.sessions.set(id, session);
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    return this.sessions.get(id);
  }

  async getSessionWithComputedTime(id: string): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    // If timer is not running or has no remaining time, return as is
    if (!session.timerRunning || session.remainingTime === null) {
      return session;
    }

    // Calculate actual remaining time based on elapsed time
    const now = new Date();
    const lastUpdated = session.lastUpdatedAt || now;
    const elapsedSeconds = Math.floor((now.getTime() - lastUpdated.getTime()) / 1000);
    const actualRemaining = Math.max(0, session.remainingTime - elapsedSeconds);

    return {
      ...session,
      remainingTime: actualRemaining,
      // If timer has reached 0, mark as not running
      timerRunning: actualRemaining > 0
    };
  }

  async getActiveSession(): Promise<Session | undefined> {
    return Array.from(this.sessions.values()).find(session => session.isActive);
  }

  async updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    
    const updatedSession = { ...session, ...updates };
    this.sessions.set(id, updatedSession);
    return updatedSession;
  }

  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const id = randomUUID();
    const message: Message = {
      ...insertMessage,
      id,
      priority: insertMessage.priority || null,
      isActive: true,
      createdAt: new Date(),
    };
    this.messages.set(id, message);
    return message;
  }

  async getSessionMessages(sessionId: string): Promise<Message[]> {
    return Array.from(this.messages.values())
      .filter(message => message.sessionId === sessionId)
      .sort((a, b) => b.createdAt!.getTime() - a.createdAt!.getTime());
  }

  async updateMessage(id: string, updates: Partial<Message>): Promise<Message | undefined> {
    const message = this.messages.get(id);
    if (!message) return undefined;
    
    const updatedMessage = { ...message, ...updates };
    this.messages.set(id, updatedMessage);
    return updatedMessage;
  }

  async listSessions(): Promise<Session[]> {
    return Array.from(this.sessions.values())
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  }

  async getUserSessions(userId: string): Promise<Session[]> {
    return Array.from(this.sessions.values())
      .filter(session => session.userId === userId)
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  }

  async deleteSession(id: string): Promise<boolean> {
    const deleted = this.sessions.delete(id);
    // Also delete associated messages
    const messagesToDelete = Array.from(this.messages.entries())
      .filter(([_, message]) => message.sessionId === id)
      .map(([messageId]) => messageId);
    
    messagesToDelete.forEach(messageId => this.messages.delete(messageId));
    return deleted;
  }
}

// Database Storage Implementation
const PostgresSessionStore = connectPg(session);

export class DatabaseStorage implements IStorage {
  sessionStore: session.Store;

  constructor() {
    this.sessionStore = new PostgresSessionStore({ 
      pool, 
      createTableIfMissing: true 
    });
  }
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async createSession(insertSession: InsertSession & { userId: string }): Promise<Session> {
    const hostKey = randomUUID(); // Generate secure host key
    
    const [session] = await db
      .insert(sessions)
      .values({
        ...insertSession,
        hostKey,
        isActive: true,
        remainingTime: null,
        timerRunning: false,
        lastUpdatedAt: new Date(),
      })
      .returning();
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    return session || undefined;
  }

  async getSessionWithComputedTime(id: string): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    if (!session) return undefined;

    // If timer is not running or has no remaining time, return as is
    if (!session.timerRunning || session.remainingTime === null) {
      return session;
    }

    // Calculate actual remaining time based on elapsed time
    const now = new Date();
    const lastUpdated = session.lastUpdatedAt || now;
    const elapsedSeconds = Math.floor((now.getTime() - lastUpdated.getTime()) / 1000);
    const actualRemaining = Math.max(0, session.remainingTime - elapsedSeconds);

    return {
      ...session,
      remainingTime: actualRemaining,
      // If timer has reached 0, mark as not running
      timerRunning: actualRemaining > 0
    };
  }

  async getActiveSession(): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.isActive, true)).limit(1);
    return session || undefined;
  }

  async listSessions(): Promise<Session[]> {
    return await db.select().from(sessions).orderBy(desc(sessions.createdAt));
  }

  async getUserSessions(userId: string): Promise<Session[]> {
    return await db.select().from(sessions).where(eq(sessions.userId, userId)).orderBy(desc(sessions.createdAt));
  }

  async deleteSession(id: string): Promise<boolean> {
    // Delete associated messages first
    await db.delete(messages).where(eq(messages.sessionId, id));
    
    // Delete the session
    const result = await db.delete(sessions).where(eq(sessions.id, id));
    return (result.rowCount || 0) > 0;
  }

  async updateSession(id: string, updates: Partial<Session>): Promise<Session | undefined> {
    const [session] = await db
      .update(sessions)
      .set(updates)
      .where(eq(sessions.id, id))
      .returning();
    return session || undefined;
  }

  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const [message] = await db
      .insert(messages)
      .values({
        ...insertMessage,
        isActive: true,
      })
      .returning();
    return message;
  }

  async getSessionMessages(sessionId: string): Promise<Message[]> {
    return await db
      .select()
      .from(messages)
      .where(eq(messages.sessionId, sessionId))
      .orderBy(desc(messages.createdAt));
  }

  async updateMessage(id: string, updates: Partial<Message>): Promise<Message | undefined> {
    const [message] = await db
      .update(messages)
      .set(updates)
      .where(eq(messages.id, id))
      .returning();
    return message || undefined;
  }
}

export const storage = new DatabaseStorage();
