import type { HubConnection } from '@microsoft/signalr';

import { ApiError } from '../errors';
import { hubError, watchTrip } from '../tracking';
import type { TripLiveState } from '../types';

type Handler = (...args: unknown[]) => void;

/** A stand-in for SignalR's HubConnection: records calls and lets the test push messages. */
class FakeConnection {
  readonly handlers = new Map<string, Handler>();
  readonly invoked: unknown[][] = [];
  reconnected: Handler = () => undefined;
  reconnecting: Handler = () => undefined;
  closed: Handler = () => undefined;
  stopped = false;
  watchResult: () => Promise<TripLiveState> = async () => state('InProgress');

  on(name: string, handler: Handler) {
    this.handlers.set(name, handler);
  }
  onreconnecting(handler: Handler) {
    this.reconnecting = handler;
  }
  onreconnected(handler: Handler) {
    this.reconnected = handler;
  }
  onclose(handler: Handler) {
    this.closed = handler;
  }
  async start() {}
  async stop() {
    this.stopped = true;
  }
  async invoke(...args: unknown[]) {
    this.invoked.push(args);
    return this.watchResult();
  }
  push(name: string, message: unknown) {
    this.handlers.get(name)?.(message);
  }
}

const tripId = '7B0E3A55-0000-4000-8000-000000000001';

function state(status: 'NotStarted' | 'InProgress'): TripLiveState {
  return {
    tripId: tripId.toLowerCase(),
    status: status === 'InProgress' ? 2 : 1,
    latitude: 6.9,
    longitude: 79.86,
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(fake = new FakeConnection()) {
  const seen = {
    states: [] as TripLiveState[],
    positions: [] as unknown[],
    connected: [] as boolean[],
    errors: [] as ApiError[],
  };
  let url = '';
  let token = '';
  const watch = watchTrip({
    baseUrl: 'http://api.test/',
    accessToken: async () => 'token-1',
    tripId,
    handlers: {
      onState: (value) => seen.states.push(value),
      onPosition: (value) => seen.positions.push(value),
      onConnected: (value) => seen.connected.push(value),
      onError: (value) => seen.errors.push(value),
    },
    connect: (hubUrl, accessToken) => {
      url = hubUrl;
      void accessToken().then((value) => {
        token = value;
      });
      return fake as unknown as HubConnection;
    },
  });
  return { fake, seen, watch, url: () => url, token: () => token };
}

describe('watchTrip', () => {
  it('watches the trip through the gateway and reports its state', async () => {
    const { fake, seen, url, token } = setup();
    await flush();

    expect(url()).toBe('http://api.test/hubs/tracking');
    expect(token()).toBe('token-1');
    expect(fake.invoked).toEqual([['Watch', tripId]]);
    expect(seen.states).toHaveLength(1);
    expect(seen.connected).toEqual([true]);
  });

  it('passes on positions and status changes of this trip only', async () => {
    const { fake, seen } = setup();
    await flush();

    fake.push('Position', {
      tripId: tripId.toLowerCase(),
      latitude: 7,
      longitude: 80,
      recordedAt: '2026-12-10T05:00:00Z',
    });
    fake.push('Position', {
      tripId: 'another',
      latitude: 1,
      longitude: 1,
      recordedAt: '2026-12-10T05:00:00Z',
    });
    fake.push('Status', { ...state('InProgress'), status: 3 });

    expect(seen.positions).toHaveLength(1);
    expect(seen.states.map((value) => value.status)).toEqual([2, 3]);
  });

  it('watches again after a reconnect', async () => {
    const { fake, seen } = setup();
    await flush();

    fake.reconnecting();
    fake.reconnected();
    await flush();

    expect(fake.invoked).toHaveLength(2);
    expect(seen.connected).toEqual([true, false, true]);
  });

  it('reports a refused watch with the backend code', async () => {
    const fake = new FakeConnection();
    fake.watchResult = async () => {
      throw new Error(
        "An unexpected error occurred invoking 'Watch' on the server. HubException: tracking.forbidden",
      );
    };
    const { seen } = setup(fake);
    await flush();

    expect(seen.errors[0]?.code).toBe('tracking.forbidden');
    expect(seen.errors[0]?.status).toBe(403);
  });

  it('stops the connection and ignores later messages', async () => {
    const { fake, seen, watch } = setup();
    await flush();
    await watch.stop();
    fake.push('Position', { tripId, latitude: 7, longitude: 80, recordedAt: '' });

    expect(fake.stopped).toBe(true);
    expect(seen.positions).toHaveLength(0);
  });
});

describe('hubError', () => {
  it('treats an unknown failure as a network problem', () => {
    expect(hubError(new Error('WebSocket failed to connect')).isNetwork).toBe(true);
  });
});
