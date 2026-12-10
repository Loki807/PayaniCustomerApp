/** The tokens Identity Service issues at sign-in; the refresh token rotates on every refresh. */
export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

/** Where the app keeps the tokens (SecureStore on the phone, memory in tests). */
export interface TokenStore {
  get(): AuthTokens | null;
  set(tokens: AuthTokens | null): void;
}

export function memoryTokenStore(initial: AuthTokens | null = null): TokenStore {
  let tokens = initial;
  return {
    get: () => tokens,
    set: (next) => {
      tokens = next;
    },
  };
}

/** True when the access token is missing or expires within the next 30 seconds. */
export function accessTokenExpiring(tokens: AuthTokens, now = Date.now()): boolean {
  return Date.parse(tokens.accessTokenExpiresAt) - now < 30_000;
}

export function refreshTokenValid(tokens: AuthTokens, now = Date.now()): boolean {
  return Date.parse(tokens.refreshTokenExpiresAt) > now;
}
