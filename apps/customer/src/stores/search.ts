import { TripType, type StopResponse } from '@payani/api';
import { create } from 'zustand';

import { colomboToday } from '../lib/format';
import { storage, storageKeys } from '../lib/storage';

export type StopChoice = Pick<StopResponse, 'id' | 'name' | 'code'>;
export type SearchTripType = typeof TripType.Bus | typeof TripType.SharedVan;

interface SearchState {
  from: StopChoice | null;
  to: StopChoice | null;
  date: string;
  tripType: SearchTripType;
  setFrom(stop: StopChoice): void;
  setTo(stop: StopChoice): void;
  swap(): void;
  setDate(date: string): void;
  setTripType(type: SearchTripType): void;
  /** Restores the last search (stops and type, not the date) at start-up. */
  restore(): Promise<void>;
  remember(): void;
}

export const useSearch = create<SearchState>((set, get) => ({
  from: null,
  to: null,
  date: colomboToday(),
  tripType: TripType.Bus,
  setFrom: (from) => set({ from }),
  setTo: (to) => set({ to }),
  swap: () => set(({ from, to }) => ({ from: to, to: from })),
  setDate: (date) => set({ date }),
  setTripType: (tripType) => set({ tripType }),
  async restore() {
    const raw = await storage.get(storageKeys.recentSearch);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as Pick<SearchState, 'from' | 'to' | 'tripType'>;
      set({
        from: saved.from,
        to: saved.to,
        tripType: saved.tripType === TripType.SharedVan ? TripType.SharedVan : TripType.Bus,
      });
    } catch {
      // Ignore a damaged value.
    }
  },
  remember() {
    const { from, to, tripType } = get();
    void storage.set(storageKeys.recentSearch, JSON.stringify({ from, to, tripType }));
  },
}));
