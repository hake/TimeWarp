import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { insertSessionSchema, insertMessageSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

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
            // Broadcast timer updates to all clients in the session
            for (const [id, client] of Array.from(clients.entries())) {
              if (client.sessionId === message.sessionId && client.ws.readyState === WebSocket.OPEN) {
                client.ws.send(JSON.stringify({
                  type: 'timer_update',
                  remaining: message.remaining,
                  isRunning: message.isRunning
                }));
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
  app.post("/api/sessions", async (req, res) => {
    try {
      const sessionData = insertSessionSchema.parse(req.body);
      const session = await storage.createSession(sessionData);
      res.json(session);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid session data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create session" });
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
