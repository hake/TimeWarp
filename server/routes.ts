import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { insertSessionSchema, insertMessageSchema } from "@shared/schema";
import { z } from "zod";
import { setupAuth } from "./auth";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);
  
  // Setup authentication first
  setupAuth(app);

  // WebSocket server for real-time messaging
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  const clients = new Map<string, { ws: WebSocket; role: 'presenter' | 'host'; sessionId?: string }>();

  wss.on('connection', (ws, request) => {
    const clientId = Math.random().toString(36).substring(7);
    
    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        switch (message.type) {
          case 'join':
            clients.set(clientId, {
              ws,
              role: message.role,
              sessionId: message.sessionId
            });
            
            // Send current session state to new client
            if (message.sessionId) {
              const session = await storage.getSession(message.sessionId);
              const messages = await storage.getSessionMessages(message.sessionId);
              
              ws.send(JSON.stringify({
                type: 'session_state',
                session,
                messages
              }));
            }
            break;
            
          case 'message':
            if (message.sessionId && message.content) {
              const newMessage = await storage.createMessage({
                sessionId: message.sessionId,
                content: message.content,
                sender: message.sender || 'host',
                type: message.messageType || 'custom',
                priority: message.priority || 'normal'
              });
              
              // Broadcast to all clients in the session
              for (const [id, client] of Array.from(clients.entries())) {
                if (client.sessionId === message.sessionId && client.ws.readyState === WebSocket.OPEN) {
                  client.ws.send(JSON.stringify({
                    type: 'new_message',
                    message: newMessage
                  }));
                }
              }
            }
            break;
            
          case 'timer_update':
            // Verify host key for timer updates
            if (message.sessionId && message.hostKey) {
              const session = await storage.getSession(message.sessionId);
              if (session && session.hostKey === message.hostKey) {
                // Broadcast timer updates to all clients in the session
                for (const [id, client] of Array.from(clients.entries())) {
                  if (client.sessionId === message.sessionId && client.ws.readyState === WebSocket.OPEN) {
                    client.ws.send(JSON.stringify({
                      type: 'timer_update',
                      sessionId: message.sessionId,
                      remaining: message.remaining,
                      isRunning: message.isRunning
                    }));
                  }
                }
              }
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
      }
    });

    ws.on('close', () => {
      clients.delete(clientId);
    });
  });

  // REST API routes
  
  // Get user's sessions (without hostKey for security)
  app.get("/api/sessions", async (req, res) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ message: "Authentication required" });
      }
      
      const sessions = await storage.getUserSessions(req.user!.id);
      // Remove hostKey from public responses
      const publicSessions = sessions.map(({ hostKey, ...session }) => session);
      res.json(publicSessions);
    } catch (error) {
      res.status(500).json({ message: "Failed to get sessions" });
    }
  });

  // Create new session with URLs
  app.post("/api/sessions", async (req, res) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ message: "Authentication required" });
      }
      
      const sessionData = insertSessionSchema.parse(req.body);
      const session = await storage.createSession({
        ...sessionData,
        userId: req.user!.id
      });
      
      // Generate URLs for the session
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const presenterUrl = `${baseUrl}/presenter/${session.id}`;
      const hostUrl = `${baseUrl}/host/${session.id}?hostKey=${session.hostKey}`;
      
      res.json({
        ...session,
        presenterUrl,
        hostUrl
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid session data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create session" });
    }
  });

  // Get specific session (without hostKey for security)
  app.get("/api/sessions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const session = await storage.getSession(id);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      // Remove hostKey from public response
      const { hostKey, ...publicSession } = session;
      res.json(publicSession);
    } catch (error) {
      res.status(500).json({ message: "Failed to get session" });
    }
  });

  // Delete session
  app.delete("/api/sessions/:id", async (req, res) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ message: "Authentication required" });
      }
      
      const { id } = req.params;
      const { hostKey } = req.query;
      
      // Verify session ownership and host key
      const session = await storage.getSession(id);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      if (session.userId !== req.user!.id) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (session.hostKey !== hostKey) {
        return res.status(403).json({ message: "Invalid host key" });
      }
      
      const deleted = await storage.deleteSession(id);
      if (!deleted) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      res.json({ message: "Session deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete session" });
    }
  });

  // Timer control endpoint (host only)
  app.post("/api/sessions/:id/timer", async (req, res) => {
    try {
      const { id } = req.params;
      const { hostKey, action, remaining, isRunning } = req.body;
      
      // Verify host key
      const session = await storage.getSession(id);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      if (session.hostKey !== hostKey) {
        return res.status(403).json({ message: "Invalid host key" });
      }
      
      // Broadcast timer update to all clients in the session
      for (const [clientId, client] of Array.from(clients.entries())) {
        if (client.sessionId === id && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({
            type: 'timer_update',
            sessionId: id,
            remaining: remaining,
            isRunning: isRunning
          }));
        }
      }
      
      res.json({ message: "Timer update sent", action, remaining, isRunning });
    } catch (error) {
      res.status(500).json({ message: "Failed to update timer" });
    }
  });

  app.get("/api/sessions/active", async (req, res) => {
    try {
      const session = await storage.getActiveSession();
      if (!session) {
        return res.status(404).json({ message: "No active session found" });
      }
      res.json(session);
    } catch (error) {
      res.status(500).json({ message: "Failed to get active session" });
    }
  });

  app.patch("/api/sessions/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const session = await storage.updateSession(id, updates);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      res.json(session);
    } catch (error) {
      res.status(500).json({ message: "Failed to update session" });
    }
  });

  app.get("/api/sessions/:id/messages", async (req, res) => {
    try {
      const { id } = req.params;
      const messages = await storage.getSessionMessages(id);
      res.json(messages);
    } catch (error) {
      res.status(500).json({ message: "Failed to get messages" });
    }
  });

  app.post("/api/messages", async (req, res) => {
    try {
      const messageData = insertMessageSchema.parse(req.body);
      const message = await storage.createMessage(messageData);
      res.json(message);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid message data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create message" });
    }
  });

  return httpServer;
}
