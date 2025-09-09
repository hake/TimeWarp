import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import PresenterView from "@/components/presenter-view";
import HostDashboard from "@/components/host-dashboard";
import FloatingNotifications from "@/components/floating-notifications";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Clock } from "lucide-react";
import type { Session, Message } from "@shared/schema";

export default function Home() {
  const [currentView, setCurrentView] = useState<'presenter' | 'host'>('presenter');
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [notifications, setNotifications] = useState<Array<{
    id: string;
    title: string;
    message: string;
    type: 'info' | 'warning' | 'error' | 'success';
    timestamp: Date;
  }>>([]);
  const [presenterMessage, setPresenterMessage] = useState<{ content: string; priority: string } | null>(null);
  const presenterTimerRef = useRef<{ updateFromExternal: (remaining: number, isRunning: boolean) => void } | null>(null);
  const { toast } = useToast();

  // Fetch active session
  const { data: session, isLoading } = useQuery<Session>({
    queryKey: ['/api/sessions/active'],
    retry: false,
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (sessionData: { title: string; presenterName: string; duration: number }) => {
      const response = await apiRequest('POST', '/api/sessions', sessionData);
      return response.json();
    },
    onSuccess: (newSession) => {
      setActiveSession(newSession);
      queryClient.invalidateQueries({ queryKey: ['/api/sessions/active'] });
      toast({
        title: "Session Created",
        description: "New presentation session started successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to create session. Please try again.",
        variant: "destructive",
      });
    },
  });

  // WebSocket connection
  const { socket, sendMessage } = useWebSocket({
    onMessage: (data: any) => {
      switch (data.type) {
        case 'new_message':
          // Handle new message received
          if (currentView === 'presenter') {
            // Show full-screen message for presenter
            setPresenterMessage({
              content: data.message.content,
              priority: data.message.priority
            });
          }
          queryClient.invalidateQueries({ queryKey: ['/api/sessions', activeSession?.id, 'messages'] });
          break;
        case 'timer_update':
          // Update timer state for presenter
          if (currentView === 'presenter' && presenterTimerRef.current) {
            presenterTimerRef.current.updateFromExternal(data.remaining, data.isRunning);
          }
          break;
        case 'session_state':
          if (data.session) {
            setActiveSession(data.session);
          }
          break;
      }
    }
  });

  // Set active session from query or create default
  useEffect(() => {
    if (session) {
      setActiveSession(session);
    } else if (!isLoading && !session && !createSessionMutation.isPending && !activeSession) {
      // Create a default session only if not already creating one
      createSessionMutation.mutate({
        title: "Presentation Session",
        presenterName: "Presenter",
        duration: 15 * 60, // 15 minutes
      });
    }
  }, [session, isLoading]);

  // Join WebSocket room when session is available
  useEffect(() => {
    if (activeSession && socket) {
      sendMessage({
        type: 'join',
        role: currentView,
        sessionId: activeSession.id
      });
    }
  }, [activeSession, currentView, socket, sendMessage]);

  const addNotification = (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => {
    const notification = {
      id: Math.random().toString(36).substring(7),
      title,
      message,
      type,
      timestamp: new Date(),
    };
    
    setNotifications(prev => [notification, ...prev]);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== notification.id));
    }, 5000);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  if (isLoading || !activeSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Clock className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading presentation timer...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation Header */}
      <header className="bg-card border-b border-border px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Clock className="h-4 w-4 text-primary-foreground" />
            </div>
            <h1 className="text-xl font-semibold text-foreground">Presentation Timer</h1>
          </div>
          
          <div className="flex items-center space-x-4">
            {/* Connection Status */}
            <div className="flex items-center space-x-2 text-sm">
              <div className="relative">
                <div className="w-3 h-3 bg-success rounded-full"></div>
                <div className="absolute inset-0 w-3 h-3 bg-success rounded-full pulse-ring"></div>
              </div>
              <span className="text-muted-foreground">
                {socket?.readyState === WebSocket.OPEN ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            
            {/* Mode Toggle */}
            <div className="flex bg-muted rounded-lg p-1">
              <Button
                variant={currentView === 'presenter' ? 'default' : 'ghost'}
                size="sm"
                className="px-3 py-1 text-sm font-medium"
                onClick={() => setCurrentView('presenter')}
                data-testid="button-presenter-mode"
              >
                Presenter
              </Button>
              <Button
                variant={currentView === 'host' ? 'default' : 'ghost'}
                size="sm"
                className="px-3 py-1 text-sm font-medium"
                onClick={() => setCurrentView('host')}
                data-testid="button-host-mode"
              >
                Host
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {currentView === 'presenter' ? (
          <PresenterView 
            session={activeSession}
            onSendMessage={sendMessage}
            onNotification={addNotification}
            presenterMessage={presenterMessage}
            onDismissMessage={() => setPresenterMessage(null)}
            timerRef={presenterTimerRef}
          />
        ) : (
          <HostDashboard 
            session={activeSession}
            onSendMessage={sendMessage}
          />
        )}
      </main>

      {/* Floating Notifications */}
      <FloatingNotifications 
        notifications={notifications}
        onRemove={removeNotification}
      />
    </div>
  );
}
