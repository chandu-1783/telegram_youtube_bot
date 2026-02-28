import { SupportedLang } from '../config';

export interface VideoSession {
  videoId: string;
  title: string;
  transcript: string;
  summary: string;
  language: SupportedLang;
  lastActive: number;
  chatHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
}

class SessionStore {
  private sessions: Map<number, VideoSession> = new Map();
  private readonly TTL = 60 * 60 * 1000; // 1 hour

  set(userId: number, session: VideoSession): void {
    session.lastActive = Date.now();
    this.sessions.set(userId, session);
  }

  get(userId: number): VideoSession | null {
    const session = this.sessions.get(userId);
    if (!session) return null;

    // Check TTL
    if (Date.now() - session.lastActive > this.TTL) {
      this.sessions.delete(userId);
      return null;
    }

    session.lastActive = Date.now();
    return session;
  }

  update(userId: number, updates: Partial<VideoSession>): void {
    const session = this.get(userId);
    if (session) {
      this.set(userId, { ...session, ...updates });
    }
  }

  delete(userId: number): void {
    this.sessions.delete(userId);
  }

  addMessage(userId: number, role: 'user' | 'assistant', content: string): void {
    const session = this.get(userId);
    if (session) {
      session.chatHistory.push({ role, content });
      // Keep last 10 exchanges to manage context window
      if (session.chatHistory.length > 20) {
        session.chatHistory = session.chatHistory.slice(-20);
      }
      this.set(userId, session);
    }
  }

  // Cleanup expired sessions
  cleanup(): void {
    const now = Date.now();
    for (const [userId, session] of this.sessions.entries()) {
      if (now - session.lastActive > this.TTL) {
        this.sessions.delete(userId);
      }
    }
  }
}

export const sessionStore = new SessionStore();

// Cleanup every 30 minutes
setInterval(() => sessionStore.cleanup(), 30 * 60 * 1000);
