import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr';

import { ApiError } from './errors';
import type { TripLiveState } from './types';

/** A vehicle position pushed by the tracking hub (`Position`). */
export interface TripPosition {
  tripId: string;
  latitude: number;
  longitude: number;
  speedKmh?: number | null;
  heading?: number | null;
  recordedAt: string;
}

export interface LiveTripHandlers {
  /** The trip's state: once when watching starts or resumes after a reconnect, then on every status change. */
  onState(state: TripLiveState): void;
  onPosition(position: TripPosition): void;
  /** True once watching, false while the connection is down (it reconnects by itself). */
  onConnected?(connected: boolean): void;
  /** Watching failed for good, for example `tracking.forbidden` when the user is not booked on the trip. */
  onError?(error: ApiError): void;
}

export interface WatchTripOptions {
  /** The API gateway, which forwards /hubs/tracking to Tracking Service. */
  baseUrl: string;
  /** A current access token; SignalR sends it as the access_token query string. */
  accessToken: () => Promise<string | null>;
  tripId: string;
  handlers: LiveTripHandlers;
  /** For tests: builds the hub connection instead of SignalR's builder. */
  connect?: (url: string, accessToken: () => Promise<string>) => HubConnection;
}

export interface LiveTripWatch {
  stop(): Promise<void>;
}

/** Delays between reconnect attempts; after the last one SignalR gives up and onConnected(false) stays. */
const reconnectDelays = [0, 2_000, 5_000, 10_000, 30_000, 30_000, 60_000];

function defaultConnect(url: string, accessToken: () => Promise<string>): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(url, { accessTokenFactory: accessToken })
    .withAutomaticReconnect(reconnectDelays)
    .configureLogging(LogLevel.Warning)
    .build();
}

const sameTrip = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Turns a hub failure into an ApiError: the hub sends the backend error code, such as "tracking.forbidden". */
export function hubError(error: unknown): ApiError {
  const message = error instanceof Error ? error.message : String(error);
  const code = /\b(tracking\.[a-z_]+)\b/.exec(message)?.[1];
  if (code === undefined) {
    return new ApiError(0, 'network', 'Could not reach Payani. Check your internet connection.');
  }
  return new ApiError(code === 'tracking.forbidden' ? 403 : 404, code, message);
}

/**
 * Follows one trip live through the tracking hub: calls Watch(tripId), then forwards Position and Status messages.
 * Watch is called again after every reconnect, so the state is fresh after a network drop.
 */
export function watchTrip(options: WatchTripOptions): LiveTripWatch {
  const { handlers, tripId } = options;
  const url = `${options.baseUrl.replace(/\/+$/, '')}/hubs/tracking`;
  const connection = (options.connect ?? defaultConnect)(
    url,
    async () => (await options.accessToken()) ?? '',
  );
  let stopped = false;

  async function watch(): Promise<void> {
    try {
      const state = await connection.invoke<TripLiveState>('Watch', tripId);
      if (!stopped) {
        handlers.onState(state);
        handlers.onConnected?.(true);
      }
    } catch (error) {
      if (!stopped) {
        handlers.onError?.(hubError(error));
      }
    }
  }

  connection.on('Position', (position: TripPosition) => {
    if (!stopped && sameTrip(position.tripId, tripId)) {
      handlers.onPosition(position);
    }
  });
  connection.on('Status', (state: TripLiveState) => {
    if (!stopped && sameTrip(state.tripId, tripId)) {
      handlers.onState(state);
    }
  });
  connection.onreconnecting(() => {
    if (!stopped) {
      handlers.onConnected?.(false);
    }
  });
  connection.onreconnected(() => {
    void watch();
  });
  connection.onclose(() => {
    if (!stopped) {
      handlers.onConnected?.(false);
    }
  });

  const started = connection.start().then(watch, (error: unknown) => {
    if (!stopped) {
      handlers.onConnected?.(false);
      handlers.onError?.(hubError(error));
    }
  });

  return {
    async stop() {
      stopped = true;
      await started;
      await connection.stop();
    },
  };
}
