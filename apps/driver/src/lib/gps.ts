import { ApiError, unwrap } from '@payani/api';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { create } from 'zustand';

import { useSession } from '../stores/session';
import { api } from './api';
import { PositionQueue, toFixes, type LocationReading } from './positions';
import { storage, storageKeys } from './storage';

/** The background task that receives location updates while a trip runs. */
export const gpsTaskName = 'payani-trip-gps';

/** Background: the OS wakes the task with fixes. Foreground: only while the app is open (Expo Go has no background). */
export type GpsMode = 'background' | 'foreground';

export type GpsProblem = 'permission' | 'servicesOff' | 'notRunning' | null;

interface GpsState {
  tripId: string | null;
  mode: GpsMode | null;
  lastSentAt: string | null;
  pending: number;
  problem: GpsProblem;
}

/** What the screens show about GPS sharing. */
export const useGps = create<GpsState>(() => ({
  tripId: null,
  mode: null,
  lastSentAt: null,
  pending: 0,
  problem: null,
}));

const queue = new PositionQueue();
let sending: Promise<void> | null = null;
let foregroundWatch: Location.LocationSubscription | null = null;
/** Fixes are posted at most this often from the foreground watcher; the background task batches by itself. */
const sendEveryMs = 10_000;
let lastAttempt = 0;

const updateOptions: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.High,
  timeInterval: 10_000,
  distanceInterval: 25,
  deferredUpdatesInterval: 15_000,
  activityType: Location.LocationActivityType.AutomotiveNavigation,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
};

export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

async function trackedTrip(): Promise<string | null> {
  return useGps.getState().tripId ?? (await storage.get(storageKeys.trackedTrip));
}

async function send(tripId: string): Promise<void> {
  if (useSession.getState().status === 'loading') {
    // A background task after the app was closed: nothing has read the saved session yet.
    await useSession.getState().hydrate();
  }

  while (queue.size > 0) {
    const batch = queue.peek();
    try {
      const result = await unwrap(
        api.tracking.POST('/api/tracking/trips/{tripId}/positions', {
          params: { path: { tripId } },
          body: { positions: batch },
        }),
      );
      queue.remove(batch.length);
      useGps.setState({ lastSentAt: result.state.positionAt ?? new Date().toISOString(), problem: null });
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'tracking.not_running' || error.status === 404)) {
        // The trip has ended or was cancelled: stop sharing.
        queue.clear();
        useGps.setState({ problem: 'notRunning' });
        await stopTripGps();
      }
      // Offline, or the start has not reached Tracking Service yet (409): keep the fixes for the next try.
      break;
    }
  }
  useGps.setState({ pending: queue.size });
}

/** Queues fixes and sends them; one send at a time. */
export async function recordReadings(readings: readonly LocationReading[], force = false): Promise<void> {
  queue.add(toFixes(readings));
  useGps.setState({ pending: queue.size });
  const tripId = await trackedTrip();
  if (tripId === null || sending !== null || (!force && Date.now() - lastAttempt < sendEveryMs)) {
    return;
  }

  lastAttempt = Date.now();
  sending = send(tripId).finally(() => {
    sending = null;
  });
  await sending;
}

// Must run when the JS bundle loads, so the OS can wake the task in the background (also after a restart).
if (!TaskManager.isTaskDefined(gpsTaskName)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(gpsTaskName, async ({ data, error }) => {
    if (error || !data) {
      return;
    }
    await recordReadings(data.locations, true);
  });
}

async function backgroundRunning(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(gpsTaskName);
  } catch {
    return false;
  }
}

/**
 * Starts sharing the vehicle's position for a trip. Asks for location permission (and "always" permission for the
 * background); without the background permission, or in Expo Go, the position is shared while the app is open.
 */
export async function startTripGps(
  tripId: string,
  notice: { title: string; body: string },
): Promise<GpsMode | null> {
  if (!(await Location.hasServicesEnabledAsync())) {
    useGps.setState({ problem: 'servicesOff' });
    return null;
  }

  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== Location.PermissionStatus.GRANTED) {
    useGps.setState({ problem: 'permission' });
    return null;
  }

  await stopTripGps();
  await storage.set(storageKeys.trackedTrip, tripId);
  queue.clear();
  useGps.setState({ tripId, problem: null, lastSentAt: null, pending: 0 });

  let mode: GpsMode = 'foreground';
  if (!isExpoGo() && (await TaskManager.isAvailableAsync())) {
    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.status === Location.PermissionStatus.GRANTED) {
      await Location.startLocationUpdatesAsync(gpsTaskName, {
        ...updateOptions,
        foregroundService: {
          notificationTitle: notice.title,
          notificationBody: notice.body,
          notificationColor: '#047857',
          killServiceOnDestroy: false,
        },
      });
      mode = 'background';
    }
  }

  if (mode === 'foreground') {
    foregroundWatch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 15 },
      (reading) => {
        void recordReadings([reading]);
      },
    );
  }

  useGps.setState({ mode });
  const first = await Location.getLastKnownPositionAsync();
  if (first !== null) {
    await recordReadings([first], true);
  }
  return mode;
}

/** Sends what is left (when online) and stops sharing. */
export async function stopTripGps(): Promise<void> {
  foregroundWatch?.remove();
  foregroundWatch = null;
  if (await backgroundRunning()) {
    await Location.stopLocationUpdatesAsync(gpsTaskName);
  }

  const tripId = await trackedTrip();
  if (tripId !== null && queue.size > 0 && sending === null) {
    await send(tripId).catch(() => undefined);
  }

  queue.clear();
  await storage.set(storageKeys.trackedTrip, null);
  useGps.setState({ tripId: null, mode: null, pending: 0 });
}

/** At start-up: picks up a trip whose GPS was still being shared when the app closed. */
export async function restoreTripGps(): Promise<void> {
  const tripId = await storage.get(storageKeys.trackedTrip);
  if (tripId === null) {
    return;
  }

  if (await backgroundRunning()) {
    useGps.setState({ tripId, mode: 'background' });
    return;
  }

  // Foreground sharing does not survive a restart; the trip screen offers to share again.
  await storage.set(storageKeys.trackedTrip, null);
}
