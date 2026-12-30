'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { LoadState } from '@/components/trips/LoadState';
import { LocationButtons } from '@/components/trips/LocationButtons';
import { SelectionBar, type Selection } from '@/components/trips/SelectionBar';
import { TripCalendar } from '@/components/trips/TripCalendar';
import { TripNotFound } from '@/components/trips/TripNotFound';
import { TripTimeline } from '@/components/trips/TripTimeline';
import { useTripData } from '@/components/trips/useTripData';
import { Button } from '@/components/ui/Button';
import { locationColor } from '@/lib/colors';
import {
  balanceHint,
  countNights,
  findMissing,
  formatNights,
  formatRange,
  summarize,
  toNights,
  toStays,
} from '@/lib/trips';

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  const { data, today, error, saving, load, saveNights } = useTripData();
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!data) return <LoadState error={error} onRetry={load} />;

  const trip = data.trips.find((item) => item.id === id);
  if (!trip) return <TripNotFound />;

  const { locations } = data;
  const nights = toNights(trip, data.entries, today);
  const summary = summarize(nights);
  const hint = balanceHint(locations, summary);
  const missing = findMissing(nights);
  const stays = toStays(nights).reverse();
  const tonight = nights.find((night) => night.date === today);

  // The trip may have been shortened somewhere else since the nights were selected
  const selection =
    selected && selected.from >= trip.startDate && selected.to <= trip.endDate ? selected : null;

  const select = (next: Selection | null) => {
    setSelected(next);
    setSaveError(null);
  };

  const handleDay = (date: string) => {
    if (!selection || selection.complete) {
      select({ from: date, to: date, complete: false });
      return;
    }
    const [from, to] = [selection.from, date].sort();
    select({ from, to, complete: true });
  };

  const save = async (from: string, to: string, locationId: string | null) => {
    setSaveError(null);
    const problem = await saveNights(from, to, locationId);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSelected(null);
    const count = formatNights(countNights(from, to));
    const name = locations.find((location) => location.id === locationId)?.name;
    setMessage(name ? `Saved ${count} at ${name}` : `Cleared ${count}`);
  };

  return (
    <div className={`mx-auto max-w-lg space-y-4 ${selection ? 'pb-80' : ''}`}>
      <div>
        <div className="flex items-center justify-between text-sm text-blue-700 dark:text-blue-300">
          <Link href="/trips" className="py-2">
            All trips
          </Link>
          <Link href={`/trips/${trip.id}/edit`} className="py-2">
            Edit trip
          </Link>
        </div>
        <h1 className="break-words text-2xl font-bold">{trip.name}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {formatRange(trip.startDate, trip.endDate, { year: 'numeric' })} ·{' '}
          {formatNights(nights.length)}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {locations.length === 0 && (
        <p className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          Add the places where she sleeps on the{' '}
          <Link href="/locations" className="text-blue-700 underline dark:text-blue-300">
            Locations
          </Link>{' '}
          page first.
        </p>
      )}

      <ul className="grid grid-cols-2 gap-3">
        {locations
          .filter((location) => location.countsTowardsBalance || summary.totals[location.id])
          .map((location) => {
            const { slept = 0, planned = 0 } = summary.totals[location.id] ?? {};
            return (
              <li
                key={location.id}
                className="min-w-0 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
              >
                <p className="break-words text-sm text-gray-600 dark:text-gray-400">
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: locationColor(location) }}
                    aria-hidden="true"
                  />
                  {location.name}
                </p>
                <p className="text-3xl font-bold tabular-nums">{slept}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {slept === 1 ? 'night' : 'nights'}
                  {planned > 0 && `, +${planned} planned`}
                </p>
              </li>
            );
          })}
      </ul>

      <TripTimeline nights={nights} locations={locations} />

      {hint && (
        <p className="rounded-lg bg-blue-50 p-3 text-blue-900 dark:bg-blue-950 dark:text-blue-100">
          {hint}
        </p>
      )}

      {missing && locations.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p>Not logged yet: {formatRange(missing.from, missing.to)}</p>
          <Button
            type="button"
            variant="outline"
            className="h-11 shrink-0 border-current"
            onClick={() => select({ ...missing, complete: true })}
          >
            Log {countNights(missing.from, missing.to) === 1 ? 'it' : 'them'}
          </Button>
        </div>
      )}

      {tonight?.status === 'open' && locations.length > 0 && (
        <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="font-semibold">Where is she sleeping tonight?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <LocationButtons
              locations={locations}
              disabled={saving}
              onPick={(locationId) => save(today, today, locationId)}
            />
          </div>
        </section>
      )}

      {saveError && !selection && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {saveError}
        </p>
      )}

      <section>
        <h2 className="text-lg font-semibold">Calendar</h2>
        <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">
          Tap the first night, then the last. Dashed nights are planned.
        </p>
        <TripCalendar
          nights={nights}
          locations={locations}
          today={today}
          selection={selection}
          onSelect={handleDay}
        />
      </section>

      {stays.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Stays</h2>
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {stays.map((stay) => (
              <li key={stay.from}>
                <button
                  type="button"
                  onClick={() => select({ from: stay.from, to: stay.to, complete: true })}
                  className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
                >
                  <span className="min-w-0 break-words">
                    {locations.find((location) => location.id === stay.locationId)?.name}{' '}
                    <span className="text-sm text-gray-600 dark:text-gray-400">
                      {formatRange(stay.from, stay.to)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-gray-600 dark:text-gray-400">
                    {formatNights(stay.nights)}
                    {stay.status === 'planned' && ' planned'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selection && (
        <SelectionBar
          selection={selection}
          locations={locations}
          loggedCount={
            nights.filter(
              ({ date, locationId }) => locationId && date >= selection.from && date <= selection.to
            ).length
          }
          today={today}
          saving={saving}
          error={saveError}
          onPick={(locationId) => save(selection.from, selection.to, locationId)}
          onCancel={() => select(null)}
        />
      )}

      <p
        role="status"
        className={
          message
            ? 'fixed left-1/2 top-4 z-20 !mt-0 w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white dark:bg-gray-100 dark:text-gray-900'
            : 'sr-only'
        }
      >
        {message}
      </p>
    </div>
  );
}
