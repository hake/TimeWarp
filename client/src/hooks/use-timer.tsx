import { useState, useEffect, useRef } from "react";

interface UseTimerOptions {
  initialDuration: number;
  onTimeWarning?: (remaining: number) => void;
  onTimerUpdate?: (remaining: number, isRunning: boolean) => void;
  isControlledExternally?: boolean;
}

export function useTimer({ initialDuration, onTimeWarning, onTimerUpdate, isControlledExternally = false }: UseTimerOptions) {
  const [timeRemaining, setTimeRemaining] = useState(initialDuration);
  const [isRunning, setIsRunning] = useState(false);
  const [duration, setDuration] = useState(initialDuration);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const warningsTriggeredRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (isRunning && timeRemaining > 0) {
      intervalRef.current = setInterval(() => {
        setTimeRemaining((prev) => {
          const newTime = prev - 1;
          
          // Trigger warnings for specific time thresholds
          if (onTimeWarning && !warningsTriggeredRef.current.has(newTime)) {
            const warningTimes = [5 * 60, 2 * 60, 60, 0]; // 5 min, 2 min, 1 min, time up
            if (warningTimes.includes(newTime)) {
              warningsTriggeredRef.current.add(newTime);
              onTimeWarning(newTime);
            }
          }
          
          // Stop timer when reaching 0
          if (newTime <= 0) {
            setIsRunning(false);
            return 0;
          }
          
          return newTime;
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, timeRemaining, onTimeWarning]);

  // Notify parent component of timer updates (only if not controlled externally)
  useEffect(() => {
    if (!isControlledExternally) {
      onTimerUpdate?.(timeRemaining, isRunning);
    }
  }, [timeRemaining, isRunning, onTimerUpdate, isControlledExternally]);

  // Method to update timer state from external source (WebSocket)
  const updateFromExternal = (remaining: number, running: boolean) => {
    setTimeRemaining(remaining);
    setIsRunning(running);
  };

  const startTimer = () => {
    setIsRunning(true);
  };

  const pauseTimer = () => {
    setIsRunning(false);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setTimeRemaining(duration);
    warningsTriggeredRef.current.clear();
  };

  const setTimerDuration = (minutes: number) => {
    const newDuration = minutes * 60;
    setDuration(newDuration);
    setTimeRemaining(newDuration);
    setIsRunning(false);
    warningsTriggeredRef.current.clear();
  };

  return {
    timeRemaining,
    isRunning,
    duration,
    startTimer,
    pauseTimer,
    resetTimer,
    setDuration: setTimerDuration,
    updateFromExternal,
  };
}
