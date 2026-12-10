import createClient, { type Client } from 'openapi-fetch';

import { ApiError, networkError, toApiError } from './errors';
import type { paths as BookingPaths } from './generated/booking';
import type { paths as FleetPaths } from './generated/fleet';
import type { components as IdentityComponents, paths as IdentityPaths } from './generated/identity';
import type { paths as NotificationPaths } from './generated/notification';
import type { paths as PaymentPaths } from './generated/payment';
import type { paths as TrackingPaths } from './generated/tracking';
import type { paths as TripPaths } from './generated/trip';
import { accessTokenExpiring, refreshTokenValid, type AuthTokens, type TokenStore } from './session';

type AuthResponse = IdentityComponents['schemas']['AuthResponse'];

export interface PayaniApiOptions {
  /** The API gateway, for example http://192.168.1.20:5100 in development or https://api.payani.lk. */
  baseUrl: string;
  tokens: TokenStore;
  /** Current app language (en, ta or si), sent as Accept-Language. */
  language: () => string;
  /** Called once the refresh token is rejected or has run out: the user must sign in again. */
  onSignedOut?: () => void;
  /** Called after every successful refresh with the new sign-in response (user details included). */
  onRefreshed?: (response: AuthResponse) => void;
  fetch?: (input: Request) => Promise<Response>;
}

export interface PayaniApi {
  identity: Client<IdentityPaths>;
  fleet: Client<FleetPaths>;
  trip: Client<TripPaths>;
  booking: Client<BookingPaths>;
  payment: Client<PaymentPaths>;
  tracking: Client<TrackingPaths>;
  notification: Client<NotificationPaths>;
  /** The gateway address without a trailing slash, for the live-tracking hub. */
  baseUrl: string;
  /** A current access token (refreshed first when it is about to expire), or null when signed out. */
  accessToken(): Promise<string | null>;
  /** Exchanges the refresh token for new tokens now (single flight). Resolves false when signed out. */
  refresh(): Promise<boolean>;
}

export function toTokens(response: AuthResponse): AuthTokens {
  return {
    accessToken: response.accessToken,
    accessTokenExpiresAt: response.accessTokenExpiresAt,
    refreshToken: response.refreshToken,
    refreshTokenExpiresAt: response.refreshTokenExpiresAt,
  };
}

const refreshPath = '/api/identity/auth/refresh';

/**
 * One typed client per service, all through the gateway. Every request carries the language and, when signed in,
 * the access token; the token is refreshed shortly before it expires and once more after a 401.
 */
export function createPayaniApi(options: PayaniApiOptions): PayaniApi {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const fetchImpl = options.fetch ?? ((input: Request) => globalThis.fetch(input));
  let refreshing: Promise<boolean> | null = null;

  function signOut(): void {
    options.tokens.set(null);
    options.onSignedOut?.();
  }

  async function doRefresh(): Promise<boolean> {
    const current = options.tokens.get();
    if (!current || !refreshTokenValid(current)) {
      if (current) {
        signOut();
      }
      return false;
    }

    let response: Response;
    try {
      response = await fetchImpl(
        new Request(baseUrl + refreshPath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        }),
      );
    } catch {
      // Offline: keep the session; the request itself will fail with a network error.
      return false;
    }

    if (!response.ok) {
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        signOut();
      }
      return false;
    }

    const body = (await response.json()) as AuthResponse;
    options.tokens.set(toTokens(body));
    options.onRefreshed?.(body);
    return true;
  }

  function refresh(): Promise<boolean> {
    refreshing ??= doRefresh().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  function authorize(request: Request): boolean {
    const tokens = options.tokens.get();
    request.headers.set('Accept-Language', options.language());
    if (tokens) {
      request.headers.set('Authorization', `Bearer ${tokens.accessToken}`);
      return true;
    }
    return false;
  }

  async function send(request: Request): Promise<Response> {
    const isRefresh = request.url.endsWith(refreshPath);
    const tokens = options.tokens.get();
    if (!isRefresh && tokens && accessTokenExpiring(tokens)) {
      await refresh();
    }

    const retry = request.clone();
    const hadToken = !isRefresh && authorize(request);
    let response: Response;
    try {
      response = await fetchImpl(request);
    } catch (error) {
      throw networkError(error);
    }

    if (response.status !== 401 || !hadToken || isRefresh) {
      return response;
    }

    if (!(await refresh())) {
      return response;
    }

    authorize(retry);
    try {
      return await fetchImpl(retry);
    } catch (error) {
      throw networkError(error);
    }
  }

  async function accessToken(): Promise<string | null> {
    const tokens = options.tokens.get();
    if (!tokens) {
      return null;
    }
    if (accessTokenExpiring(tokens)) {
      await refresh();
    }
    return options.tokens.get()?.accessToken ?? null;
  }

  const clientOptions = { baseUrl, fetch: send };
  return {
    identity: createClient<IdentityPaths>(clientOptions),
    fleet: createClient<FleetPaths>(clientOptions),
    trip: createClient<TripPaths>(clientOptions),
    booking: createClient<BookingPaths>(clientOptions),
    payment: createClient<PaymentPaths>(clientOptions),
    tracking: createClient<TrackingPaths>(clientOptions),
    notification: createClient<NotificationPaths>(clientOptions),
    baseUrl,
    accessToken,
    refresh,
  };
}

interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/** Returns the body of a successful call, or throws an ApiError built from the problem details. */
export async function unwrap<T>(call: Promise<FetchResult<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (!response.ok || error !== undefined) {
    throw toApiError(response.status, error);
  }
  return data as T;
}

export { ApiError };
