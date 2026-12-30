'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Trip } from '@/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { rangeError } from '@/lib/trips';

interface TripFormProps {
  trip?: Trip;
}

export const TripForm = ({ trip }: TripFormProps) => {
  const router = useRouter();
  const [name, setName] = React.useState(trip?.name ?? '');
  const [startDate, setStartDate] = React.useState(trip?.startDate ?? '');
  const [endDate, setEndDate] = React.useState(trip?.endDate ?? '');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const send = async (url: string, options: RequestInit, goTo: (result: Trip) => string) => {
    setError('');
    setBusy(true);
    try {
      const response = await fetch(url, options);
      const result = await response.json();
      if (response.ok) {
        router.push(goTo(result));
        return;
      }
      setError(result.error || 'Could not save the trip. Please try again.');
    } catch {
      setError('Could not save the trip. Check your connection and try again.');
    }
    setBusy(false);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = name.trim() ? rangeError(startDate, endDate) : 'Give the trip a name.';
    if (problem) {
      setError(problem);
      return;
    }
    send(
      '/api/trips',
      {
        method: trip ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: trip?.id, name, startDate, endDate }),
      },
      (saved) => `/trips/${saved.id}`
    );
  };

  const handleDelete = () => {
    if (!trip || !confirm(`Delete "${trip.name}"? The nights you logged are kept.`)) return;
    send(`/api/trips?id=${trip.id}`, { method: 'DELETE' }, () => '/trips');
  };

  return (
    <div className="mx-auto max-w-lg">
      <Link
        href={trip ? `/trips/${trip.id}` : '/trips'}
        className="inline-block py-2 text-sm text-blue-700 dark:text-blue-300"
      >
        {trip ? 'Back to trip' : 'All trips'}
      </Link>
      <h1 className="text-2xl font-bold">{trip ? 'Edit trip' : 'New trip'}</h1>
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <div>
          <label htmlFor="name" className="mb-1 block text-sm font-medium">
            Name
          </label>
          <Input
            id="name"
            className="h-11 text-base"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="startDate" className="mb-1 block text-sm font-medium">
              First night
            </label>
            <Input
              id="startDate"
              type="date"
              className="h-11 text-base"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="endDate" className="mb-1 block text-sm font-medium">
              Last night
            </label>
            <Input
              id="endDate"
              type="date"
              className="h-11 text-base"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy}
          className="h-11 w-full bg-blue-600 text-white hover:bg-blue-700"
        >
          {trip ? 'Save changes' : 'Create trip'}
        </Button>
        {trip && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={handleDelete}
            className="h-11 w-full text-red-700 dark:text-red-300"
          >
            Delete trip
          </Button>
        )}
      </form>
    </div>
  );
};
