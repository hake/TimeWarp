import { useState } from "react";
import TimerDisplay from "@/components/timer-display";
import NotificationPanel from "@/components/notification-panel";
import { useTimer } from "@/hooks/use-timer";
import type { Session } from "@shared/schema";

interface PresenterViewProps {
  session: Session;
  onSendMessage: (message: any) => void;
  onNotification: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export default function PresenterView({ session, onSendMessage, onNotification }: PresenterViewProps) {
  const {
    timeRemaining,
    isRunning,
    startTimer,
    pauseTimer,
    resetTimer,
    setDuration
  } = useTimer({
    initialDuration: session.duration,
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
    },
    onTimerUpdate: (remaining: number, running: boolean) => {
      // Send timer updates to host via WebSocket
      onSendMessage({
        type: 'timer_update',
        sessionId: session.id,
        remaining,
        isRunning: running
      });
    }
  });

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-80px)]">
      {/* Main Timer Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-8 lg:p-16">
        <TimerDisplay
          timeRemaining={timeRemaining}
          sessionTitle={session.title}
          isRunning={isRunning}
          onStart={startTimer}
          onPause={pauseTimer}
          onReset={resetTimer}
          onSetDuration={setDuration}
        />
      </div>

      {/* Notifications Panel */}
      <div className="lg:w-80 xl:w-96 bg-card border-l border-border">
        <NotificationPanel sessionId={session.id} />
      </div>
    </div>
  );
}
