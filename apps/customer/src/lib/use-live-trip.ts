import { ApiError, TrackingStatus, watchTrip, type TripLiveState, type TripPosition } from '@payani/api';
import { useEffect, useState } from 'react';

import { api } from './api';

export interface LivePosition {
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  heading: number | null;
  at: string;
}

export interface LiveTrip {
  status: TrackingStatus | null;
  position: LivePosition | null;
  connected: boolean;
  error: ApiError | null;
}

function fromState(state: TripLiveState): LivePosition | null {
  if (
    state.latitude === undefined ||
    state.latitude === null ||
    state.longitude === undefined ||
    state.longitude === null
  ) {
    return null;
  }
  return {
    latitude: state.latitude,
    longitude: state.longitude,
    speedKmh: state.speedKmh ?? null,
    heading: state.heading ?? null,
    at: state.positionAt ?? new Date().toISOString(),
  };
}

function fromPosition(position: TripPosition): LivePosition {
  return {
    latitude: position.latitude,
    longitude: position.longitude,
    speedKmh: position.speedKmh ?? null,
    heading: position.heading ?? null,
    at: position.recordedAt,
  };
}

const initial: LiveTrip = { status: null, position: null, connected: false, error: null };

/** Follows a trip on the tracking hub while the screen is open. */
export function useLiveTrip(tripId: string): LiveTrip {
  const [live, setLive] = useState<{ tripId: string; value: LiveTrip }>({ tripId, value: initial });

  useEffect(() => {
    const watch = watchTrip({
      baseUrl: api.baseUrl,
      accessToken: () => api.accessToken(),
      tripId,
      handlers: {
        onState: (state) =>
          setLive((current) => ({
            tripId,
            value: {
              ...current.value,
              status: state.status,
              position: fromState(state) ?? current.value.position,
              error: null,
            },
          })),
        onPosition: (position) =>
          setLive((current) => ({ tripId, value: { ...current.value, position: fromPosition(position) } })),
        onConnected: (connected) =>
          setLive((current) => ({ tripId, value: { ...current.value, connected } })),
        onError: (error) => setLive((current) => ({ tripId, value: { ...current.value, error } })),
      },
    });
    return () => {
      void watch.stop();
    };
  }, [tripId]);

  // A different trip shows nothing from the previous one while its first state arrives.
  return live.tripId === tripId ? live.value : initial;
}
