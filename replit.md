# Presentation Timer & Messaging System

## Overview

This is a real-time presentation timer and messaging application that allows hosts to manage presentation sessions and send live messages to presenters. The system supports dual views - a presenter view with a prominent timer display and notification panel, and a host dashboard for session management and messaging control. Built with a modern React frontend and Express backend, featuring WebSocket communication for real-time updates.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript and Vite for development
- **UI Framework**: Tailwind CSS with shadcn/ui component library (New York style)
- **State Management**: TanStack Query for server state and caching
- **Routing**: Wouter for lightweight client-side routing
- **Real-time Communication**: Custom WebSocket hook for live updates
- **Form Handling**: React Hook Form with Zod validation

### Backend Architecture
- **Runtime**: Node.js with Express server
- **Language**: TypeScript with ES modules
- **API Pattern**: RESTful endpoints with WebSocket support
- **Session Management**: In-memory storage with interface for future database integration
- **Real-time Features**: WebSocket Server for live messaging and timer synchronization
- **Development**: Hot reload with Vite integration in development mode

### Data Storage
- **ORM**: Drizzle ORM configured for PostgreSQL
- **Database**: PostgreSQL (Neon serverless) with connection pooling
- **Schema**: Three main entities - Users, Sessions, and Messages
- **Current Implementation**: Memory-based storage for development with database-ready interface
- **Migration**: Drizzle Kit for schema migrations

### Authentication & Authorization
- **Current State**: Basic user schema prepared but not fully implemented
- **Storage**: Session-based authentication structure in place
- **Security**: Password field included in user schema for future implementation

### External Dependencies
- **Database**: Neon PostgreSQL serverless database
- **UI Components**: Radix UI primitives for accessible components
- **Styling**: Google Fonts (Inter, Fira Code) for typography
- **Development**: Replit integration with banner and cartographer plugins
- **Real-time**: Native WebSocket API for live communication

### Key Features
- **Dual View System**: Separate interfaces for presenters and hosts
- **Timer Management**: Countdown timer with play/pause/reset controls
- **Real-time Messaging**: Live message delivery with priority levels
- **Session Management**: Create and manage presentation sessions
- **Responsive Design**: Mobile-optimized interface
- **Toast Notifications**: User feedback system with custom toast implementation