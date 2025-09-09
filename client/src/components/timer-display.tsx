import { Button } from "@/components/ui/button";
import { Play, Pause, RotateCcw } from "lucide-react";

interface TimerDisplayProps {
  timeRemaining: number;
  sessionTitle: string;
  isRunning: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onSetDuration: (minutes: number) => void;
}

export default function TimerDisplay({
  timeRemaining,
  sessionTitle,
  isRunning,
  onStart,
  onPause,
  onReset,
  onSetDuration
}: TimerDisplayProps) {
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const durations = [5, 10, 15, 20, 30];

  return (
    <div className="text-center space-y-6">
      <div className="text-6xl lg:text-8xl xl:text-9xl font-bold timer-display text-foreground" data-testid="text-timer-display">
        {formatTime(timeRemaining)}
      </div>
      <div className="text-lg lg:text-xl text-muted-foreground font-medium" data-testid="text-session-title">
        Session: {sessionTitle}
      </div>
      
      {/* Timer Controls */}
      <div className="flex items-center justify-center space-x-4 mt-8">
        <Button
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3"
          onClick={isRunning ? onPause : onStart}
          data-testid={isRunning ? "button-pause-timer" : "button-start-timer"}
        >
          {isRunning ? (
            <>
              <Pause className="h-4 w-4 mr-2" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-4 w-4 mr-2" />
              Start
            </>
          )}
        </Button>
        <Button
          variant="outline"
          className="px-6 py-3"
          onClick={onReset}
          data-testid="button-reset-timer"
        >
          <RotateCcw className="h-4 w-4 mr-2" />
          Reset
        </Button>
      </div>

      {/* Quick Duration Settings */}
      <div className="flex items-center justify-center space-x-2 mt-6">
        <span className="text-sm text-muted-foreground">Quick Set:</span>
        {durations.map((duration) => (
          <Button
            key={duration}
            variant={timeRemaining === duration * 60 ? "default" : "outline"}
            size="sm"
            className="px-3 py-1 text-sm"
            onClick={() => onSetDuration(duration)}
            data-testid={`button-set-duration-${duration}`}
          >
            {duration}m
          </Button>
        ))}
      </div>
    </div>
  );
}
