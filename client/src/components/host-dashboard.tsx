import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import { useTimer } from "@/hooks/use-timer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { Clock, Mic, MicOff, Volume2, ThumbsUp, Play, Pause, RotateCcw } from "lucide-react";
import type { Session, Message } from "@shared/schema";

interface HostDashboardProps {
  session: Session;
  onSendMessage: (message: any) => void;
}

interface TimerState {
  remainingTime: number;
  timerRunning: boolean;
}

export default function HostDashboard({ session, onSendMessage }: HostDashboardProps) {
  const [customMessage, setCustomMessage] = useState("");
  const [messagePriority, setMessagePriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const { toast } = useToast();

  // Get initial timer state from session (persisted state)
  const initialRemaining = session.remainingTime !== null ? session.remainingTime : session.duration;
  const initialRunning = session.timerRunning || false;

  // Timer mutation for persisting state to database
  const updateTimerStateMutation = useMutation({
    mutationFn: async (timerState: TimerState) => {
      return await fetch(`/api/sessions/${session.id}/timer-state`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          hostKey: session.hostKey,
          remainingTime: timerState.remainingTime,
          timerRunning: timerState.timerRunning,
        }),
      });
    },
    onSuccess: () => {
      // Invalidate session cache to keep it in sync
      queryClient.invalidateQueries({ queryKey: ['/api/sessions', session.id] });
    },
  });

  // Timer management for host (controls presenter timer)
  const {
    timeRemaining,
    isRunning,
    startTimer: originalStartTimer,
    pauseTimer: originalPauseTimer,
    resetTimer: originalResetTimer,
    setDuration: originalSetDuration,
    updateFromExternal
  } = useTimer({
    initialDuration: session.duration,
    onTimerUpdate: (remaining: number, running: boolean) => {
      // Only send WebSocket updates for real-time display
      // Database updates are handled separately on state transitions
      onSendMessage({
        type: 'timer_update',
        sessionId: session.id,
        remaining,
        isRunning: running
      });
    }
  });

  // Helper function to persist timer state to database on state transitions only
  const persistTimerState = (remaining: number, running: boolean) => {
    updateTimerStateMutation.mutate({
      remainingTime: remaining,
      timerRunning: running,
    });
  };

  // Wrapped timer controls that also persist state on transitions
  const startTimer = () => {
    originalStartTimer();
    persistTimerState(timeRemaining, true);
  };

  const pauseTimer = () => {
    originalPauseTimer();
    persistTimerState(timeRemaining, false);
  };

  const resetTimer = () => {
    originalResetTimer();
    persistTimerState(session.duration, false);
  };

  const setDuration = (minutes: number) => {
    originalSetDuration(minutes);
    persistTimerState(minutes * 60, false);
  };

  // Initialize timer with persisted state on component mount
  useEffect(() => {
    if (initialRemaining !== session.duration || initialRunning) {
      // Use updateFromExternal to set initial state without triggering onTimerUpdate
      updateFromExternal(initialRemaining, initialRunning);
    }
  }, [initialRemaining, initialRunning, updateFromExternal]); // Run when state changes

  // Fetch session messages
  const { data: messages = [] } = useQuery<Message[]>({
    queryKey: ['/api/sessions', session.id, 'messages'],
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (messageData: { content: string; type: string; priority: string }) => {
      const response = await apiRequest('POST', '/api/messages', {
        sessionId: session.id,
        content: messageData.content,
        sender: 'host',
        type: messageData.type,
        priority: messageData.priority,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/sessions', session.id, 'messages'] });
    },
  });

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const sendQuickMessage = (type: string) => {
    const quickMessages = {
      '5_min_warning': { content: 'Time Warning: 5 minutes remaining', priority: 'important' },
      'mic_muted': { content: 'Your microphone appears to be muted', priority: 'urgent' },
      'speak_up': { content: 'Please speak up - hard to hear in the back', priority: 'normal' },
      'great_job': { content: 'Great job! Keep it up!', priority: 'normal' },
    };

    const messageData = quickMessages[type as keyof typeof quickMessages];
    if (messageData) {
      sendMessageMutation.mutate({
        content: messageData.content,
        type: 'quick',
        priority: messageData.priority,
      });

      // Send via WebSocket
      onSendMessage({
        type: 'message',
        sessionId: session.id,
        content: messageData.content,
        sender: 'host',
        messageType: 'quick',
        priority: messageData.priority,
      });

      toast({
        title: "Message Sent",
        description: messageData.content,
      });
    }
  };

  const sendCustomMessage = () => {
    if (customMessage.trim()) {
      sendMessageMutation.mutate({
        content: customMessage,
        type: 'custom',
        priority: messagePriority,
      });

      // Send via WebSocket
      onSendMessage({
        type: 'message',
        sessionId: session.id,
        content: customMessage,
        sender: 'host',
        messageType: 'custom',
        priority: messagePriority,
      });

      setCustomMessage("");
      
      toast({
        title: "Message Sent",
        description: customMessage,
      });
    }
  };

  const elapsed = session.duration - timeRemaining;
  const progressPercentage = session.duration > 0 ? Math.round((elapsed / session.duration) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto p-6 lg:p-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Timer Overview */}
        <div className="lg:col-span-2 space-y-6">
          {/* Timer Status Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-xl">Timer Status</CardTitle>
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-success rounded-full"></div>
                <span className="text-sm text-muted-foreground">Active Session</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <div className="text-2xl font-bold text-foreground timer-display" data-testid="text-remaining-time">
                    {formatTime(timeRemaining)}
                  </div>
                  <div className="text-sm text-muted-foreground">Remaining</div>
                </div>
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <div className="text-2xl font-bold text-foreground timer-display" data-testid="text-elapsed-time">
                    {formatTime(elapsed)}
                  </div>
                  <div className="text-sm text-muted-foreground">Elapsed</div>
                </div>
                <div className="text-center p-4 bg-muted/50 rounded-lg">
                  <div className="text-2xl font-bold text-foreground timer-display" data-testid="text-total-time">
                    {formatTime(session.duration)}
                  </div>
                  <div className="text-sm text-muted-foreground">Total</div>
                </div>
              </div>

              {/* Timer Controls */}
              <div className="flex items-center justify-center space-x-4 mb-4">
                <Button
                  className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2"
                  onClick={isRunning ? pauseTimer : startTimer}
                  data-testid={isRunning ? "button-pause-timer" : "button-start-timer"}
                >
                  {isRunning ? (
                    <>
                      <Pause className="h-4 w-4 mr-2" />
                      Pause Timer
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      Start Timer
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  className="px-4 py-2"
                  onClick={resetTimer}
                  data-testid="button-reset-timer"
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Reset
                </Button>
              </div>

              {/* Quick Duration Settings */}
              <div className="flex items-center justify-center space-x-2 mb-4">
                <span className="text-sm text-muted-foreground">Quick Set:</span>
                {[5, 10, 15, 20, 30].map((duration) => (
                  <Button
                    key={duration}
                    variant={timeRemaining === duration * 60 ? "default" : "outline"}
                    size="sm"
                    className="px-3 py-1 text-sm"
                    onClick={() => setDuration(duration)}
                    data-testid={`button-set-duration-${duration}`}
                  >
                    {duration}m
                  </Button>
                ))}
              </div>

              {/* Progress Bar */}
              <div>
                <div className="flex justify-between text-sm text-muted-foreground mb-2">
                  <span>Progress</span>
                  <span data-testid="text-progress-percentage">{progressPercentage}%</span>
                </div>
                <Progress value={progressPercentage} className="h-2" />
              </div>
            </CardContent>
          </Card>

          {/* Presenter Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Presenter Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Presenter Name</label>
                  <p className="text-foreground" data-testid="text-presenter-name">{session.presenterName}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Session Title</label>
                  <p className="text-foreground" data-testid="text-session-title">{session.title}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Start Time</label>
                  <p className="text-foreground" data-testid="text-start-time">
                    {session.startTime ? new Date(session.startTime).toLocaleTimeString() : 'Not started'}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground">Status</label>
                  <Badge variant="secondary" className="bg-success/10 text-success">
                    <div className="w-1.5 h-1.5 bg-success rounded-full mr-1"></div>
                    {isRunning ? 'Presenting' : 'Ready'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Messaging Panel */}
        <div className="space-y-6">
          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full bg-warning hover:bg-warning/90 text-warning-foreground"
                onClick={() => sendQuickMessage('5_min_warning')}
                data-testid="button-send-5min-warning"
              >
                <Clock className="h-4 w-4 mr-2" />
                Send 5 Min Warning
              </Button>
              <Button
                className="w-full bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                onClick={() => sendQuickMessage('mic_muted')}
                data-testid="button-send-mic-muted"
              >
                <MicOff className="h-4 w-4 mr-2" />
                Mic is Muted
              </Button>
              <Button
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
                onClick={() => sendQuickMessage('speak_up')}
                data-testid="button-send-speak-up"
              >
                <Volume2 className="h-4 w-4 mr-2" />
                Please Speak Up
              </Button>
              <Button
                className="w-full bg-success hover:bg-success/90 text-success-foreground"
                onClick={() => sendQuickMessage('great_job')}
                data-testid="button-send-great-job"
              >
                <ThumbsUp className="h-4 w-4 mr-2" />
                Great Job!
              </Button>
            </CardContent>
          </Card>

          {/* Custom Message */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Send Custom Message</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                placeholder="Type your message to the presenter..."
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                data-testid="textarea-custom-message"
              />
              <div className="flex items-center justify-between">
                <Select value={messagePriority} onValueChange={(value: 'normal' | 'important' | 'urgent') => setMessagePriority(value)}>
                  <SelectTrigger className="w-32" data-testid="select-message-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="important">Important</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={sendCustomMessage}
                  disabled={!customMessage.trim() || sendMessageMutation.isPending}
                  data-testid="button-send-custom-message"
                >
                  Send Message
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Message History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Message History</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {messages.map((message) => (
                  <div key={message.id} className="bg-muted/50 rounded-lg p-3" data-testid={`message-${message.id}`}>
                    <p className="text-sm text-foreground">{message.content}</p>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-muted-foreground capitalize">{message.type}</span>
                      <span className="text-xs text-muted-foreground">
                        {message.createdAt ? new Date(message.createdAt).toLocaleTimeString() : ''}
                      </span>
                    </div>
                  </div>
                ))}
                {messages.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">No messages sent yet</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
