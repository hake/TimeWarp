import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { Message } from "@shared/schema";

interface NotificationPanelProps {
  sessionId: string;
}

export default function NotificationPanel({ sessionId }: NotificationPanelProps) {
  // Fetch session messages
  const { data: messages = [] } = useQuery<Message[]>({
    queryKey: ['/api/sessions', sessionId, 'messages'],
    refetchInterval: 1000, // Refresh every second for real-time updates
  });

  const activeMessages = messages.filter(m => m.isActive);
  const messageHistory = messages.filter(m => !m.isActive || messages.indexOf(m) > 2);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'border-destructive/20 bg-destructive/10';
      case 'important':
        return 'border-warning/20 bg-warning/10';
      default:
        return 'border-border bg-muted/50';
    }
  };

  const formatTimeAgo = (date: Date) => {
    const now = new Date();
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000 / 60);
    if (diff < 1) return 'Just now';
    if (diff === 1) return '1 minute ago';
    return `${diff} minutes ago`;
  };

  return (
    <div className="p-6 space-y-4">
      <h3 className="text-lg font-semibold text-foreground">Live Messages</h3>
      
      {/* Active Notifications */}
      {activeMessages.map((message) => (
        <div 
          key={message.id} 
          className={`rounded-lg p-4 notification-enter border ${getPriorityColor(message.priority || 'normal')}`}
          data-testid={`notification-${message.id}`}
        >
          <div className="flex items-start space-x-3">
            <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
              message.priority === 'urgent' ? 'bg-destructive' :
              message.priority === 'important' ? 'bg-warning' : 'bg-primary'
            }`}></div>
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">{message.content}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {message.createdAt ? formatTimeAgo(new Date(message.createdAt)) : ''}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
              data-testid={`button-dismiss-${message.id}`}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>
      ))}

      {/* Message History */}
      <div className="space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground">Recent Messages</h4>
        
        {messageHistory.slice(0, 5).map((message) => (
          <div key={message.id} className="bg-muted/50 rounded-lg p-3" data-testid={`history-message-${message.id}`}>
            <p className="text-sm text-foreground">{message.content}</p>
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-muted-foreground capitalize">{message.sender}</span>
              <span className="text-xs text-muted-foreground">
                {message.createdAt ? formatTimeAgo(new Date(message.createdAt)) : ''}
              </span>
            </div>
          </div>
        ))}
        
        {messageHistory.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">No message history</p>
        )}
      </div>
    </div>
  );
}
