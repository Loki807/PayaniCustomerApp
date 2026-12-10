import {
  SeatStatus,
  SeatType,
  type SeatCellResponse,
  type SeatLayoutResponse,
  type SeatState,
} from '@payani/api';

export type SeatView =
  | {
      kind: 'seat';
      seatNumber: string;
      state: 'available' | 'selected' | 'held' | 'booked' | 'blocked';
      ladiesOnly: boolean;
      sleeper: boolean;
    }
  | { kind: 'driver' }
  | { kind: 'door' }
  | { kind: 'empty' };

export interface DeckView {
  deck: number;
  rows: SeatView[][];
}

/**
 * Lays the vehicle's seat layout out as rows of cells for drawing, with each seat's live state (from the seat map)
 * and whether the customer has picked it. Cells the layout leaves out are aisles or gaps.
 */
export function buildSeatGrid(
  layout: SeatLayoutResponse,
  states: readonly SeatState[],
  selected: readonly string[],
): DeckView[] {
  const stateBySeat = new Map(states.map((state) => [state.seatNumber, state]));
  const picked = new Set(selected);
  const decks: DeckView[] = [];

  for (let deck = 1; deck <= Math.max(1, layout.decks); deck++) {
    const cells = layout.cells.filter((cell) => cell.deck === deck);
    if (cells.length === 0) {
      continue;
    }

    const rows: SeatView[][] = [];
    for (let row = 1; row <= layout.rows; row++) {
      const line: SeatView[] = [];
      for (let column = 1; column <= layout.columns; column++) {
        const cell = cells.find((item) => item.row === row && item.column === column);
        line.push(cell ? toView(cell, stateBySeat.get(cell.seatNumber), picked) : { kind: 'empty' });
      }
      if (line.some((cell) => cell.kind !== 'empty')) {
        rows.push(line);
      }
    }
    decks.push({ deck, rows });
  }

  return decks;
}

function toView(cell: SeatCellResponse, state: SeatState | undefined, picked: ReadonlySet<string>): SeatView {
  if (cell.seatType === SeatType.Driver) {
    return { kind: 'driver' };
  }
  if (cell.seatType === SeatType.Door) {
    return { kind: 'door' };
  }
  if (cell.seatType === SeatType.Aisle) {
    return { kind: 'empty' };
  }

  const ladiesOnly = state?.ladiesOnly ?? cell.ladiesOnly;
  const sleeper = cell.seatType === SeatType.Sleeper;
  if (!cell.isBookable || state === undefined) {
    return { kind: 'seat', seatNumber: cell.seatNumber, state: 'blocked', ladiesOnly, sleeper };
  }
  if (picked.has(cell.seatNumber) && state.status === SeatStatus.Available) {
    return { kind: 'seat', seatNumber: cell.seatNumber, state: 'selected', ladiesOnly, sleeper };
  }

  const live =
    state.status === SeatStatus.Booked ? 'booked' : state.status === SeatStatus.Held ? 'held' : 'available';
  return { kind: 'seat', seatNumber: cell.seatNumber, state: live, ladiesOnly, sleeper };
}

/** Taps a seat: picks it if free and under the limit, or lets it go if already picked. */
export function toggleSeat(
  selected: readonly string[],
  seatNumber: string,
  view: SeatView,
  maxSeats: number,
): string[] {
  if (view.kind !== 'seat') {
    return [...selected];
  }
  if (selected.includes(seatNumber)) {
    return selected.filter((seat) => seat !== seatNumber);
  }
  if (view.state !== 'available' || selected.length >= maxSeats) {
    return [...selected];
  }
  return [...selected, seatNumber];
}

/** Drops picked seats that someone else has taken since (after a seat map refresh). */
export function stillFree(selected: readonly string[], states: readonly SeatState[]): string[] {
  const free = new Set(
    states.filter((state) => state.status === SeatStatus.Available).map((state) => state.seatNumber),
  );
  return selected.filter((seat) => free.has(seat));
}
