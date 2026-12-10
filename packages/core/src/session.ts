import { toTokens, type AuthResponse, type AuthTokens, type AuthUser } from '@payani/api';
import { create, type StoreApi, type UseBoundStore } from 'zustand';

import type { KeyValueStorage } from './storage';

interface StoredSession {
  tokens: AuthTokens;
  user: AuthUser;
}

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

export interface SessionState {
  status: SessionStatus;
  tokens: AuthTokens | null;
  user: AuthUser | null;
  /** Reads the saved session once at start-up (and again in a background task, where nothing else did). */
  hydrate(): Promise<void>;
  signIn(response: AuthResponse): void;
  setTokens(tokens: AuthTokens | null): void;
  setUser(user: AuthUser): void;
  signOut(): void;
}

export type SessionStore = UseBoundStore<StoreApi<SessionState>>;

/** The signed-in user and their tokens, saved under `key` so the app stays signed in after a restart. */
export function createSessionStore(storage: KeyValueStorage, key: string): SessionStore {
  function persist(tokens: AuthTokens | null, user: AuthUser | null): void {
    const value = tokens && user ? JSON.stringify({ tokens, user } satisfies StoredSession) : null;
    void storage.set(key, value);
  }

  return create<SessionState>((set, get) => ({
    status: 'loading',
    tokens: null,
    user: null,
    async hydrate() {
      const raw = await storage.get(key);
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
}
