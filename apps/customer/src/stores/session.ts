import type { AuthResponse, AuthTokens, AuthUser } from '@payani/api';
import { toTokens } from '@payani/api';
import { create } from 'zustand';

import { storage, storageKeys } from '../lib/storage';

interface StoredSession {
  tokens: AuthTokens;
  user: AuthUser;
}

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  tokens: AuthTokens | null;
  user: AuthUser | null;
  /** Reads the saved session once at start-up. */
  hydrate(): Promise<void>;
  signIn(response: AuthResponse): void;
  setTokens(tokens: AuthTokens | null): void;
  setUser(user: AuthUser): void;
  signOut(): void;
}

function persist(tokens: AuthTokens | null, user: AuthUser | null): void {
  const value = tokens && user ? JSON.stringify({ tokens, user } satisfies StoredSession) : null;
  void storage.set(storageKeys.session, value);
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  tokens: null,
  user: null,
  async hydrate() {
    const raw = await storage.get(storageKeys.session);
    if (raw) {
      try {
        const saved = JSON.parse(raw) as StoredSession;
        if (Date.parse(saved.tokens.refreshTokenExpiresAt) > Date.now()) {
          set({ status: 'signedIn', tokens: saved.tokens, user: saved.user });
          return;
        }
      } catch {
        // A damaged value: start signed out.
      }
    }
    set({ status: 'signedOut', tokens: null, user: null });
  },
  signIn(response) {
    const tokens = toTokens(response);
    set({ status: 'signedIn', tokens, user: response.user });
    persist(tokens, response.user);
  },
  setTokens(tokens) {
    if (tokens === null) {
      get().signOut();
      return;
    }
    set({ tokens });
    persist(tokens, get().user);
  },
  setUser(user) {
    set({ user });
    persist(get().tokens, user);
  },
  signOut() {
    set({ status: 'signedOut', tokens: null, user: null });
    persist(null, null);
  },
}));
