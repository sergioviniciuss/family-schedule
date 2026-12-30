'use client';

import Link from 'next/link';
import { LoadState } from '@/components/trips/LoadState';
import { TripTimeline } from '@/components/trips/TripTimeline';
import { useTripData } from '@/components/trips/useTripData';
import { countNights, formatRange, summarize, toNights } from '@/lib/trips';
import { formatDate } from '@/lib/utils';

export default function TripsPage() {
  const { data, error, load } = useTripData();
  if (!data) return <LoadState error={error} onRetry={load} />;

  const today = formatDate(new Date());

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-bold">Your trips</h1>
      {data.trips.length === 0 && (
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Create a trip to start. Nights you have already logged between its dates will appear in
          it.
        </p>
      )}
      <ul className="mt-4 space-y-3">
        {data.trips.map((trip) => {
          const nights = toNights(trip, data.entries, today);
          const { totals } = summarize(nights);
          let progress = `Night ${countNights(trip.startDate, today)} of ${nights.length}`;
          if (trip.endDate < today) progress = 'Finished';
          if (trip.startDate > today) progress = 'Not started';
          return (
            <li key={trip.id}>
              <Link
                href={`/trips/${trip.id}`}
                className="block space-y-2 rounded-xl border border-gray-200 bg-white p-4 hover:border-blue-500 dark:border-gray-700 dark:bg-gray-800"
              >
                <span className="block break-words font-semibold">{trip.name}</span>
                <span className="block text-sm text-gray-600 dark:text-gray-400">
                  {formatRange(trip.startDate, trip.endDate, { year: 'numeric' })} · {progress}
                </span>
                <TripTimeline nights={nights} locations={data.locations} />
                <span className="block text-sm text-gray-600 dark:text-gray-400">
                  {data.locations
                    .filter(({ id, countsTowardsBalance }) => countsTowardsBalance || totals[id])
                    .map(({ id, name }) => `${name} ${totals[id]?.slept ?? 0}`)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href="/trips/new"
        className="mt-4 flex h-11 items-center justify-center rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700"
      >
        New trip
      </Link>
    </div>
  );
}
