import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useRef } from "react";
import PresenterView from "@/components/presenter-view";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import type { Session } from "@shared/schema";

export default function PresenterPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { toast } = useToast();
  const [presenterMessage, setPresenterMessage] = useState<{ content: string; priority: string } | null>(null);
  const presenterTimerRef = useRef<{ updateFromExternal: (remaining: number, isRunning: boolean) => void } | null>(null);

  // Fetch session data
  const { data: session, isLoading, error } = useQuery<Session>({
    queryKey: ['/api/sessions', sessionId],
    enabled: !!sessionId,
  });

  // WebSocket connection for presenter
  const { socket, sendMessage } = useWebSocket({
    onMessage: (data: any) => {
      switch (data.type) {
        case 'new_message':
          // Show full-screen message for presenter
          setPresenterMessage({
            content: data.message.content,
            priority: data.message.priority
          });
          break;
        case 'timer_update':
          // Update timer state for presenter
          if (presenterTimerRef.current) {
            presenterTimerRef.current.updateFromExternal(data.remaining, data.isRunning);
          }
          break;
        case 'session_state':
          // Session state handled by PresenterView
          break;
        default:
          break;
      }
    }
  });

  // Join session as presenter
  useEffect(() => {
    if (socket && sessionId) {
      sendMessage({
        type: 'join',
        role: 'presenter',
        sessionId
      });
    }
  }, [socket, sessionId, sendMessage]);

  const handleNotification = (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => {
    toast({
      title,
      description: message,
      variant: type === 'error' ? 'destructive' : 'default',
    });
  };

  const dismissMessage = () => {
    setPresenterMessage(null);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading session...</p>
        </div>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <AlertCircle className="h-12 w-12 text-destructive mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">Session Not Found</h3>
            <p className="text-muted-foreground text-center mb-6">
              The presentation session you're looking for doesn't exist or has been deleted.
            </p>
            <Button asChild>
              <Link href="/sessions">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Sessions
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Minimal Header for Presenter */}
      <header className="absolute top-0 left-0 right-0 z-10 bg-background/80 backdrop-blur-sm border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-sm">
              <Button variant="ghost" size="sm" asChild className="text-xs">
                <Link href="/sessions">
                  <ArrowLeft className="h-3 w-3 mr-1" />
                  Exit
                </Link>
              </Button>
              <span className="text-muted-foreground">•</span>
              <span className="text-muted-foreground">Presenter Mode</span>
            </div>
            <div className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded">
              {session.title}
            </div>
          </div>
        </div>
      </header>

      {/* Presenter View - Full Screen */}
      <div className="pt-12">
        <PresenterView 
          session={session}
          onSendMessage={sendMessage}
          onNotification={handleNotification}
          presenterMessage={presenterMessage}
          onDismissMessage={dismissMessage}
          timerRef={presenterTimerRef}
        />
      </div>
    </div>
  );
}