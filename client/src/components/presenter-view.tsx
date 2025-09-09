import { useState, useEffect } from "react";
import { useTimer } from "@/hooks/use-timer";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Session } from "@shared/schema";

interface PresenterViewProps {
  session: Session;
  onSendMessage: (message: any) => void;
  onNotification: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
  presenterMessage?: { content: string; priority: string } | null;
  onDismissMessage?: () => void;
  timerRef?: React.MutableRefObject<{ updateFromExternal: (remaining: number, isRunning: boolean) => void } | null>;
}

export default function PresenterView({ 
  session, 
  onSendMessage, 
  onNotification, 
  presenterMessage,
  onDismissMessage,
  timerRef 
}: PresenterViewProps) {
  
  const timer = useTimer({
    initialDuration: session.duration,
    isControlledExternally: true,
    onTimeWarning: (remaining: number) => {
      if (remaining === 5 * 60) {
        onNotification('Time Warning', '5 minutes remaining', 'warning');
      } else if (remaining === 2 * 60) {
        onNotification('Time Warning', '2 minutes remaining', 'warning');
      } else if (remaining === 60) {
        onNotification('Time Warning', '1 minute remaining', 'error');
      } else if (remaining === 0) {
        onNotification('Time Up', 'Your presentation time has ended', 'error');
      }
    }
  });

  const { timeRemaining, isRunning } = timer;

  // Expose timer methods to parent via ref
  useEffect(() => {
    if (timerRef) {
      timerRef.current = {
        updateFromExternal: timer.updateFromExternal
      };
    }
  }, [timerRef, timer.updateFromExternal]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const dismissFullScreenMessage = () => {
    onDismissMessage?.();
  };

  return (
    <div className="min-h-[calc(100vh-80px)] bg-background relative">
      {/* Main Timer Display - Full Screen */}
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-80px)] p-8">
        <div className="text-center space-y-8">
          {/* Timer Display */}
          <div className="space-y-4">
            <div className="text-8xl lg:text-9xl xl:text-[12rem] font-bold timer-display text-foreground tracking-tight" data-testid="text-timer-display">
              {formatTime(timeRemaining)}
            </div>
            <div className="text-2xl lg:text-3xl text-muted-foreground font-medium" data-testid="text-session-title">
              {session.title}
            </div>
            <div className="text-lg text-muted-foreground">
              Presenter: {session.presenterName}
            </div>
          </div>

          {/* Timer Status Indicator */}
          <div className="flex items-center justify-center space-x-3">
            <div className={`w-4 h-4 rounded-full ${isRunning ? 'bg-success' : 'bg-muted-foreground'}`}></div>
            <span className="text-lg text-muted-foreground">
              {isRunning ? 'Presentation Running' : 'Timer Paused'}
            </span>
          </div>
        </div>
      </div>

      {/* Full Screen Message Overlay */}
      {presenterMessage && (
        <div className="fixed inset-0 bg-background/95 backdrop-blur-sm z-50 flex items-center justify-center p-8">
          <div className="text-center space-y-8 max-w-4xl">
            <div className={`text-4xl lg:text-6xl xl:text-7xl font-bold leading-tight ${
              presenterMessage.priority === 'urgent' ? 'text-destructive' :
              presenterMessage.priority === 'important' ? 'text-warning' : 'text-primary'
            }`}>
              {presenterMessage.content}
            </div>
            <Button
              onClick={dismissFullScreenMessage}
              size="lg"
              className="text-lg px-8 py-4"
              data-testid="button-dismiss-fullscreen-message"
            >
              <X className="h-5 w-5 mr-2" />
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
