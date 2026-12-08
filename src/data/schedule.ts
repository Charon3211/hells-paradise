import type { SplitId } from './types';

/**
 * Weekly split schedule — fixed:
 * Mon LEG | Tue UPR | Wed LWR | Thu PSH | Fri RST | Sat PUL | Sun CC
 */
export const WEEK_ORDER: [string, SplitId][] = [
  ['MON', 'LEG'],
  ['TUE', 'UPR'],
  ['WED', 'LWR'],
  ['THU', 'PSH'],
  ['FRI', 'RST'],
  ['SAT', 'PUL'],
  ['SUN', 'CC'],
];

const BY_DOW: Record<number, SplitId> = {
  1: 'LEG', // Mon
  2: 'UPR', // Tue
  3: 'LWR', // Wed
  4: 'PSH', // Thu
  5: 'RST', // Fri
  6: 'PUL', // Sat
  0: 'CC', // Sun
};

/** Scheduled split for a JS day-of-week (0=Sun … 6=Sat). */
export const splitForDow = (dow: number): SplitId => BY_DOW[dow] ?? 'RST';

export const DOW_LABELS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
