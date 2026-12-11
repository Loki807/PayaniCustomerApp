import { addDays, colomboToday } from '@payani/core';

export type EarningsPeriod = 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth';

export const earningsPeriods: readonly EarningsPeriod[] = ['thisWeek', 'lastWeek', 'thisMonth', 'lastMonth'];

/** Monday (yyyy-MM-dd) of the week holding the date; payout weeks run Monday to Sunday, Sri Lanka time. */
export function mondayOf(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(isoDate, -((weekday + 6) % 7));
}

/** The from/to dates (inclusive) of a period, ending today at the latest. */
export function periodRange(
  period: EarningsPeriod,
  today: string = colomboToday(),
): { from: string; to: string } {
  switch (period) {
    case 'thisWeek':
      return { from: mondayOf(today), to: today };
    case 'lastWeek': {
      const monday = addDays(mondayOf(today), -7);
      return { from: monday, to: addDays(monday, 6) };
    }
    case 'thisMonth':
      return { from: `${today.slice(0, 8)}01`, to: today };
    case 'lastMonth': {
      const firstOfThisMonth = `${today.slice(0, 8)}01`;
      const lastOfPrevious = addDays(firstOfThisMonth, -1);
      return { from: `${lastOfPrevious.slice(0, 8)}01`, to: lastOfPrevious };
    }
  }
}
