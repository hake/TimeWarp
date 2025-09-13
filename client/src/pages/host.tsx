import { useParams, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import HostDashboard from "@/components/host-dashboard";
import { useWebSocket } from "@/hooks/use-websocket";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowLeft, Lock } from "lucide-react";
import { Link } from "wouter";
import type { Session } from "@shared/schema";

export default function HostPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const search = useSearch();
  const hostKey = new URLSearchParams(search).get('hostKey');
  const { toast } = useToast();
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

  // Fetch session data
  const { data: session, isLoading, error } = useQuery<Session>({
    queryKey: ['/api/sessions', sessionId],
    enabled: !!sessionId,
  });

  // Check authorization - trust URL hostKey and verify through actions
  useEffect(() => {
    if (session && hostKey) {
      // Trust the URL hostKey (will be validated server-side on actions)
      setIsAuthorized(true);
    } else if (session && !hostKey) {
      setIsAuthorized(false);
      toast({
        title: "Host Key Required",
        description: "You need a valid host key to access this session.",
        variant: "destructive",
      });
    }
  }, [session, hostKey, toast]);

  // WebSocket connection for host
  const { socket, sendMessage } = useWebSocket({
    onMessage: (data: any) => {
      // Handle any host-specific WebSocket messages
      switch (data.type) {
        case 'session_state':
          // Session state updates handled by HostDashboard
          break;
        default:
          break;
      }
    }
  });

  // Join session as host when authorized
  useEffect(() => {
    if (socket && sessionId && isAuthorized && hostKey) {
      sendMessage({
        type: 'join',
        role: 'host',
        sessionId,
        hostKey
      });
    }
  }, [socket, sessionId, isAuthorized, hostKey, sendMessage]);

  // Enhanced sendMessage function with hostKey
  const sendHostMessage = (message: any) => {
    if (hostKey) {
      sendMessage({
        ...message,
        hostKey
      });
    } else {
      toast({
        title: "Error",
        description: "Host key is required for this action.",
        variant: "destructive",
      });
    }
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

  if (isAuthorized === false) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Lock className="h-12 w-12 text-warning mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">Access Denied</h3>
            <p className="text-muted-foreground text-center mb-6">
              You don't have permission to control this presentation session. 
              Please check your host URL or contact the session creator.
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

  if (isAuthorized === null) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Verifying access...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/sessions">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Sessions
                </Link>
              </Button>
              <div>
                <h1 className="text-xl font-bold text-foreground">Host Dashboard</h1>
                <p className="text-sm text-muted-foreground">
                  {session.title} • {session.presenterName}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <div className="px-3 py-1 bg-success/10 text-success text-xs font-medium rounded-full">
                Host Mode
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Host Dashboard */}
      <HostDashboard 
        session={session}
        onSendMessage={sendHostMessage}
      />
    </div>
  );
}