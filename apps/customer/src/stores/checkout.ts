import type { HoldResponse, TripSegmentQuote } from '@payani/api';
import { create } from 'zustand';

/**
 * The seats the customer holds while filling in passengers and paying. The deadline is computed from the server's
 * secondsLeft, so a phone clock that is off does not shorten or stretch the 10 minutes.
 */
export interface ActiveHold {
  hold: HoldResponse;
  quote: TripSegmentQuote;
  deadline: number;
}

interface CheckoutState {
  active: ActiveHold | null;
  start(hold: HoldResponse, quote: TripSegmentQuote, now?: number): void;
  clear(): void;
}

export const useCheckout = create<CheckoutState>((set) => ({
  active: null,
  start: (hold, quote, now = Date.now()) =>
    set({ active: { hold, quote, deadline: now + hold.secondsLeft * 1000 } }),
  clear: () => set({ active: null }),
}));
