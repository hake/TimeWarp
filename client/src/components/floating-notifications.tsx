import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'success';
  timestamp: Date;
}

interface FloatingNotificationsProps {
  notifications: Notification[];
  onRemove: (id: string) => void;
}

export default function FloatingNotifications({ notifications, onRemove }: FloatingNotificationsProps) {
  const getNotificationStyles = (type: string) => {
    switch (type) {
      case 'error':
        return 'border-destructive/20 bg-destructive/10';
      case 'warning':
        return 'border-warning/20 bg-warning/10';
      case 'success':
        return 'border-success/20 bg-success/10';
      default:
        return 'border-border bg-card';
    }
  };

  const getIndicatorColor = (type: string) => {
    switch (type) {
      case 'error':
        return 'bg-destructive';
      case 'warning':
        return 'bg-warning';
      case 'success':
        return 'bg-success';
      default:
        return 'bg-primary';
    }
  };

  return (
    <div className="fixed top-4 right-4 z-50 space-y-3" data-testid="floating-notifications">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className={`border rounded-lg shadow-lg p-4 max-w-sm notification-enter ${getNotificationStyles(notification.type)}`}
          data-testid={`floating-notification-${notification.id}`}
        >
          <div className="flex items-start space-x-3">
            <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${getIndicatorColor(notification.type)}`}></div>
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">{notification.title}</p>
              <p className="text-sm text-muted-foreground">{notification.message}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
              onClick={() => onRemove(notification.id)}
              data-testid={`button-dismiss-floating-${notification.id}`}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
