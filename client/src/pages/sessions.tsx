import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertSessionSchema } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Clock, Copy, Trash2, Plus, Users, Timer, LogOut, Settings, User } from "lucide-react";
import { z } from "zod";
import type { Session } from "@shared/schema";
import { Link } from "wouter";

const sessionSchema = insertSessionSchema.extend({
  duration: z.number().min(60).max(7200), // 1 minute to 2 hours in seconds
});

type SessionWithUrls = Session & {
  presenterUrl?: string;
  hostUrl?: string;
};

export default function SessionsPage() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const { toast } = useToast();
  const { user, logoutMutation } = useAuth();

  // Fetch all sessions
  const { data: sessions = [], isLoading, refetch } = useQuery<Session[]>({
    queryKey: ['/api/sessions'],
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (data: z.infer<typeof sessionSchema>) => {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: data.title,
          presenterName: data.presenterName,
          duration: data.duration * 60, // Convert minutes to seconds
        }),
      });
      if (!response.ok) throw new Error('Failed to create session');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      setShowCreateForm(false);
      form.reset();
      toast({
        title: "Session created",
        description: "Your presentation session has been created successfully.",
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

  // Delete session mutation
  const deleteSessionMutation = useMutation({
    mutationFn: async ({ sessionId, hostKey }: { sessionId: string; hostKey: string }) => {
      const response = await fetch(`/api/sessions/${sessionId}?hostKey=${hostKey}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to delete session');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/sessions'] });
      toast({
        title: "Session deleted",
        description: "The session has been deleted successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete session. Please check your permissions.",
        variant: "destructive",
      });
    },
  });

  const form = useForm<z.infer<typeof sessionSchema>>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      title: "",
      presenterName: "",
      duration: 15, // 15 minutes default
    },
  });

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied!",
      description: `${label} URL copied to clipboard`,
    });
  };

  const generateUrls = (session: Session) => {
    const baseUrl = window.location.origin;
    return {
      presenterUrl: `${baseUrl}/presenter/${session.id}`,
      // Note: hostKey will only be available from session creation response
      hostUrl: session.hostKey ? `${baseUrl}/host/${session.id}?hostKey=${session.hostKey}` : `${baseUrl}/host/${session.id}`,
    };
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Clock className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading sessions...</p>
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
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Timer className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-foreground">Presentation Sessions</h1>
                <p className="text-sm text-muted-foreground">Welcome back, {user?.username}</p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <Button 
                onClick={() => setShowCreateForm(true)}
                className="bg-primary hover:bg-primary/90"
                data-testid="button-create-session"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Session
              </Button>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" data-testid="button-user-menu">
                    <User className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem disabled>
                    <User className="h-4 w-4 mr-2" />
                    {user?.username}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => logoutMutation.mutate()}
                    data-testid="button-logout"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-8">
        {/* Create Session Form */}
        {showCreateForm && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Create New Session</CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit((data) => createSessionMutation.mutate(data))} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Session Title</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="e.g., Morning Keynote"
                              data-testid="input-session-title"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="presenterName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Presenter Name</FormLabel>
                          <FormControl>
                            <Input 
                              placeholder="e.g., John Smith"
                              data-testid="input-presenter-name"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="duration"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Duration (minutes)</FormLabel>
                        <FormControl>
                          <Input 
                            type="number"
                            min="1"
                            max="120"
                            placeholder="15"
                            data-testid="input-session-duration"
                            {...field}
                            onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex space-x-2">
                    <Button 
                      type="submit" 
                      disabled={createSessionMutation.isPending}
                      data-testid="button-submit-session"
                    >
                      {createSessionMutation.isPending ? "Creating..." : "Create Session"}
                    </Button>
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => setShowCreateForm(false)}
                      data-testid="button-cancel-session"
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        )}

        {/* Sessions List */}
        {sessions.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Users className="h-12 w-12 text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">No sessions yet</h3>
              <p className="text-muted-foreground text-center mb-6">
                Create your first presentation session to get started
              </p>
              <Button onClick={() => setShowCreateForm(true)} data-testid="button-create-first-session">
                <Plus className="h-4 w-4 mr-2" />
                Create Session
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {sessions.map((session) => {
              const urls = generateUrls(session);
              return (
                <Card key={session.id} className="relative hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-lg" data-testid={`text-session-title-${session.id}`}>
                          {session.title}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground mt-1">
                          {session.presenterName}
                        </p>
                      </div>
                      <Badge variant={session.isActive ? "default" : "secondary"} className="ml-2">
                        {session.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center space-x-2 text-sm">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      <span>{formatDuration(session.duration)}</span>
                    </div>
                    
                    <div className="space-y-2">
                      <Button
                        size="sm"
                        className="w-full"
                        asChild
                        data-testid={`button-open-host-${session.id}`}
                      >
                        <Link href={`/host/${session.id}?hostKey=${session.hostKey}`}>
                          <Settings className="h-3 w-3 mr-1" />
                          Open Host Dashboard
                        </Link>
                      </Button>
                      
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs"
                          onClick={() => copyToClipboard(urls.presenterUrl, "Presenter")}
                          data-testid={`button-copy-presenter-${session.id}`}
                        >
                          <Copy className="h-3 w-3 mr-1" />
                          Copy Presenter
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs"
                          onClick={() => copyToClipboard(urls.hostUrl, "Host")}
                          data-testid={`button-copy-host-${session.id}`}
                        >
                          <Copy className="h-3 w-3 mr-1" />
                          Copy Host
                        </Button>
                      </div>
                    </div>
                    
                    <div className="pt-2 border-t">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="w-full text-xs"
                        onClick={() => deleteSessionMutation.mutate({ 
                          sessionId: session.id, 
                          hostKey: session.hostKey || '' 
                        })}
                        disabled={deleteSessionMutation.isPending}
                        data-testid={`button-delete-${session.id}`}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        {deleteSessionMutation.isPending ? "Deleting..." : "Delete Session"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}