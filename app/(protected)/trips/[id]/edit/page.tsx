'use client';

import { useParams } from 'next/navigation';
import { LoadState } from '@/components/trips/LoadState';
import { TripForm } from '@/components/trips/TripForm';
import { TripNotFound } from '@/components/trips/TripNotFound';
import { useTripData } from '@/components/trips/useTripData';

export default function EditTripPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, load } = useTripData();
  if (!data) return <LoadState error={error} onRetry={load} />;

  const trip = data.trips.find((item) => item.id === id);
  return trip ? <TripForm key={trip.id} trip={trip} /> : <TripNotFound />;
}
