'use client';

import * as React from 'react';
import type { Location, SleepEntry, Trip } from '@/types';
import { formatDate } from '@/lib/utils';

interface TripData {
  trips: Trip[];
  locations: Location[];
  entries: SleepEntry[];
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (response.status === 401) throw new Error('Your session has ended. Please sign in again.');
  if (!response.ok) throw new Error('Could not load your trips. Please try again.');
  return response.json();
}

async function loadTripData(): Promise<TripData> {
  const [trips, locations] = await Promise.all([
    getJson<Trip[]>('/api/trips'),
    getJson<Location[]>('/api/locations'),
  ]);
  if (trips.length === 0) return { trips, locations, entries: [] };

  const from = trips.map((trip) => trip.startDate).sort()[0];
  const to = trips
    .map((trip) => trip.endDate)
    .sort()
    .at(-1)!;
  const entries = await getJson<SleepEntry[]>(`/api/sleep-entries?from=${from}&to=${to}`);
  return { trips, locations, entries };
}

/** Load all trips with their nights, and keep them fresh when the page is opened again. */
export function useTripData() {
  const [data, setData] = React.useState<TripData | null>(null);
  const [today, setToday] = React.useState(() => formatDate(new Date()));
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  // Changes with every load and save, so that an older response cannot undo a newer one
  const version = React.useRef(0);
  const savingRef = React.useRef(false);

  const load = React.useCallback(async () => {
    setToday(formatDate(new Date()));
    if (savingRef.current) return;
    const current = ++version.current;
    try {
      const loaded = await loadTripData();
      if (current !== version.current) return;
      setData(loaded);
      setError(null);
    } catch (err) {
      if (current !== version.current) return;
      setError(err instanceof Error ? err.message : 'Could not load your trips.');
    }
  }, []);

  React.useEffect(() => {
    load();
    // A phone can keep the page open for days, so refresh the nights and today's date
    const handleVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', handleVisible);

    let timer: ReturnType<typeof setTimeout>;
    const refreshAtMidnight = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(() => {
        load();
        refreshAtMidnight();
      }, midnight.getTime() - now.getTime());
    };
    refreshAtMidnight();

    return () => {
      version.current += 1;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [load]);

  /** Save or clear a range of nights. Returns an error message, or null when it worked. */
  const saveNights = async (from: string, to: string, locationId: string | null) => {
    if (savingRef.current) return 'Still saving. Please wait a moment.';
    savingRef.current = true;
    version.current += 1;
    setSaving(true);
    try {
      const response = await fetch('/api/sleep-entries/range', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, locationId }),
      });
      const result = await response.json();
      if (!response.ok) return (result.error as string) || 'Could not save. Please try again.';

      setData(
        (previous) =>
          previous && {
            ...previous,
            entries: [
              ...previous.entries.filter((entry) => entry.date < from || entry.date > to),
              ...(result as SleepEntry[]),
            ],
          }
      );
      return null;
    } catch {
      return 'Could not save. Check your connection and try again.';
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return { data, today, error, saving, load, saveNights };
}
