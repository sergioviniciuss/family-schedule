import type { Location, SleepEntry, Trip } from '@/types';
import { isValidDate } from './utils';

const DAY_MS = 24 * 60 * 60 * 1000;

export const MAX_NIGHTS = 366;

type TripDates = Pick<Trip, 'startDate' | 'endDate'>;

/**
 * slept: logged, up to and including tonight
 * planned: logged for a later night
 * missing: a past night that is not logged
 * open: tonight or a later night that is not logged
 */
export type NightStatus = 'slept' | 'planned' | 'missing' | 'open';

export interface Night {
  date: string;
  locationId: string | null;
  status: NightStatus;
}

export interface Stay {
  locationId: string;
  from: string;
  to: string;
  nights: number;
  status: 'slept' | 'planned';
}

export interface TripSummary {
  totals: Record<string, { slept: number; planned: number }>;
  planned: number;
  missing: number;
  open: number;
}

// YYYY-MM-DD strings are parsed as UTC, where every day has 24 hours
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Count the nights from the first to the last, including both. */
export function countNights(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
}

/** Explain what is wrong with a range of nights, or return null if it is valid. */
export function rangeError(from: unknown, to: unknown): string | null {
  if (
    typeof from !== 'string' ||
    typeof to !== 'string' ||
    !isValidDate(from) ||
    !isValidDate(to)
  ) {
    return 'Choose a valid first and last night.';
  }
  if (to < from) return 'The last night cannot be before the first.';
  if (countNights(from, to) > MAX_NIGHTS) return `Choose at most ${MAX_NIGHTS} nights.`;
  return null;
}

export function formatNights(count: number): string {
  return `${count} ${count === 1 ? 'night' : 'nights'}`;
}

export function toNights(
  trip: TripDates,
  entries: Pick<SleepEntry, 'date' | 'locationId'>[],
  today: string
): Night[] {
  const locationByDate = new Map(entries.map((entry) => [entry.date, entry.locationId]));

  return Array.from({ length: countNights(trip.startDate, trip.endDate) }, (_, index) => {
    const date = addDays(trip.startDate, index);
    const locationId = locationByDate.get(date) ?? null;
    const status: NightStatus = locationId
      ? date > today
        ? 'planned'
        : 'slept'
      : date < today
        ? 'missing'
        : 'open';
    return { date, locationId, status };
  });
}

/** Group nights in a row at the same location. */
export function toStays(nights: Night[]): Stay[] {
  const stays: Stay[] = [];

  for (const { date, locationId, status } of nights) {
    if (!locationId || (status !== 'slept' && status !== 'planned')) continue;

    const last = stays.at(-1);
    if (last?.locationId === locationId && last.status === status && addDays(last.to, 1) === date) {
      last.to = date;
      last.nights += 1;
    } else {
      stays.push({ locationId, from: date, to: date, nights: 1, status });
    }
  }

  return stays;
}

export function summarize(nights: Night[]): TripSummary {
  const summary: TripSummary = { totals: {}, planned: 0, missing: 0, open: 0 };

  for (const { locationId, status } of nights) {
    if (status !== 'slept') summary[status] += 1;
    if (locationId && (status === 'slept' || status === 'planned')) {
      summary.totals[locationId] ??= { slept: 0, planned: 0 };
      summary.totals[locationId][status] += 1;
    }
  }

  return summary;
}

/** Find the first run of past nights that are not logged. */
export function findMissing(nights: Night[]): { from: string; to: string } | null {
  const first = nights.findIndex((night) => night.status === 'missing');
  if (first === -1) return null;

  let last = first;
  while (nights[last + 1]?.status === 'missing') last += 1;
  return { from: nights[first].date, to: nights[last].date };
}

/** Suggest how to end the trip even. Only makes sense between exactly two locations. */
export function balanceHint(
  locations: Pick<Location, 'id' | 'name' | 'countsTowardsBalance'>[],
  { totals, planned, missing, open }: TripSummary
): string | null {
  const homes = locations
    .filter((location) => location.countsTowardsBalance)
    .map(({ id, name }) => ({
      name,
      nights: (totals[id]?.slept ?? 0) + (totals[id]?.planned ?? 0),
    }));
  if (homes.length !== 2) return null;

  const [low, high] = homes[0].nights <= homes[1].nights ? homes : [homes[1], homes[0]];
  const gap = high.nights - low.nights;

  if (open === 0) {
    if (missing > 0) {
      const lead = gap
        ? `${high.name} has ${gap} more ${gap === 1 ? 'night' : 'nights'}`
        : 'it is even';
      return `So far, ${lead}. ${formatNights(missing)} ${missing === 1 ? 'is' : 'are'} not logged yet.`;
    }
    const start = planned > 0 ? 'With this plan, the trip ends' : 'The trip ended';
    return gap
      ? `${start} with ${gap} more ${gap === 1 ? 'night' : 'nights'} at ${high.name}.`
      : `${start} exactly even.`;
  }

  if (open === 1 && gap === 0) {
    return 'It is even so far, with 1 open night left.';
  }

  const start = planned > 0 ? 'Counting your plan, to' : 'To';
  if (gap >= open) {
    const nights = open === 1 ? 'the last open night' : `all ${open} open nights`;
    return gap === open
      ? `${start} end even, spend ${nights} at ${low.name}.`
      : `${start} get closest to even, spend ${nights} at ${low.name}. ${high.name} would still have ${gap - open} more.`;
  }

  const atLow = Math.ceil((open + gap) / 2);
  const goal = (open + gap) % 2 === 0 ? 'end even' : 'end about even';
  return `${start} ${goal}, spend ${atLow} of the ${open} open nights at ${low.name} and ${open - atLow} at ${high.name}.`;
}

export function formatDay(date: string, options: Intl.DateTimeFormatOptions = {}): string {
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...options,
    timeZone: 'UTC',
  });
}

export function formatRange(
  from: string,
  to: string,
  options?: Intl.DateTimeFormatOptions
): string {
  return from === to
    ? formatDay(from, options)
    : `${formatDay(from, options)} – ${formatDay(to, options)}`;
}
