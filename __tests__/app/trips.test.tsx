import * as React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { addDays, countNights } from '@/lib/trips';
import TripsPage from '@/app/(protected)/trips/page';
import TripPage from '@/app/(protected)/trips/[id]/page';
import NewTripPage from '@/app/(protected)/trips/new/page';
import { LocationForm } from '@/components/locations/LocationForm';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'trip-1' }),
  useRouter: () => ({ push }),
}));

const locations = [
  { id: 'a', name: 'Parents', color: '#3b82f6', countsTowardsBalance: true },
  { id: 'b', name: 'In-laws', color: '#10b981', countsTowardsBalance: true },
];
const trip = { id: 'trip-1', name: 'Summer', startDate: '2026-12-18', endDate: '2027-01-24' };
const stay = (locationId: string, from: string, to: string) =>
  Array.from({ length: countNights(from, to) }, (_, i) => ({ locationId, date: addDays(from, i) }));

let entries: { locationId: string; date: string }[];
let trips: (typeof trip)[];
let puts: unknown[];
let putResponse: (() => Response | Promise<Response>) | null;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal('React', React);
  // Just after local midnight, when the UTC day can still be the day before
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 0, 30) });
  push.mockClear();
  entries = stay('a', '2026-12-18', '2026-12-26');
  trips = [trip];
  puts = [];
  putResponse = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/trips') return json(trips);
      if (url === '/api/locations') return json(locations);
      if (url.startsWith('/api/sleep-entries?')) return json(entries);
      if (url === '/api/sleep-entries/range') {
        const body = JSON.parse(options!.body as string);
        puts.push(body);
        if (putResponse) return putResponse();
        return json(body.locationId ? stay(body.locationId, body.from, body.to) : []);
      }
      throw new Error(`Unexpected request: ${url}`);
    })
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const openTrip = async () => {
  render(<TripPage />);
  await screen.findByRole('heading', { name: 'Summer' });
};
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const day = (name: RegExp) => screen.getByRole('button', { name });
const bar = () => within(screen.getByRole('region', { name: 'Selected nights' }));

describe('Trip page', () => {
  it('should save tonight with one tap, using the local day', async () => {
    await openTrip();
    const card = screen.getByText('Where is she sleeping tonight?').closest('section')!;
    await click(within(card).getByRole('button', { name: 'In-laws' }));

    expect(puts).toEqual([{ from: '2026-12-30', to: '2026-12-30', locationId: 'b' }]);
    expect(screen.queryByText('Where is she sleeping tonight?')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Saved 1 night at In-laws');
    expect(day(/^30 December, In-laws, today$/)).toBeInTheDocument();
  });

  it('should fill the nights that are not logged yet', async () => {
    await openTrip();
    await click(screen.getByRole('button', { name: 'Log them' }));
    expect(bar().getByText('27 Dec – 29 Dec · 3 nights')).toBeInTheDocument();
    await click(bar().getByRole('button', { name: 'In-laws' }));

    expect(puts).toEqual([{ from: '2026-12-27', to: '2026-12-29', locationId: 'b' }]);
    expect(screen.queryByText(/Not logged yet/)).not.toBeInTheDocument();
  });

  it('should plan a stay when the last night is tapped first', async () => {
    await openTrip();
    await click(day(/^5 January/));
    await click(day(/^2 January/));
    expect(bar().getByText('Where will she sleep?')).toBeInTheDocument();
    await click(bar().getByRole('button', { name: 'In-laws' }));

    expect(puts).toEqual([{ from: '2027-01-02', to: '2027-01-05', locationId: 'b' }]);
    expect(day(/^2 January, In-laws, planned$/)).toBeInTheDocument();
    expect(screen.getByText(/\+4 planned/)).toBeInTheDocument();
    expect(screen.getByText(/^Counting your plan/)).toBeInTheDocument();
  });

  it('should warn before replacing nights, and clear them', async () => {
    await openTrip();
    await click(screen.getByRole('button', { name: /^Parents 18 Dec – 26 Dec/ }));
    expect(bar().getByText('9 nights already logged here will be replaced.')).toBeInTheDocument();
    await click(bar().getByRole('button', { name: 'Clear' }));

    expect(puts).toEqual([{ from: '2026-12-18', to: '2026-12-26', locationId: null }]);
    expect(day(/^18 December, not logged$/)).toBeInTheDocument();
  });

  it('should keep the selection and nights when saving fails', async () => {
    putResponse = () => json({ error: 'Location not found' }, 404);
    await openTrip();
    await click(day(/^20 December/));
    await click(bar().getByRole('button', { name: 'In-laws' }));

    expect(bar().getByRole('alert')).toHaveTextContent('Location not found');
    expect(day(/^20 December, Parents$/)).toBeInTheDocument();
  });

  it('should send one request when a location is tapped twice', async () => {
    let finish = (_: Response) => {};
    putResponse = () => new Promise((resolve) => (finish = resolve));
    await openTrip();
    const card = screen.getByText('Where is she sleeping tonight?').closest('section')!;
    await click(within(card).getByRole('button', { name: 'In-laws' }));
    await click(within(card).getByRole('button', { name: 'Parents' }));
    await act(async () => finish(json(stay('b', '2026-12-30', '2026-12-30'))));

    expect(puts).toHaveLength(1);
    expect(day(/^30 December, In-laws/)).toBeInTheDocument();
  });

  it('should refresh the nights and today when the page is shown again', async () => {
    await openTrip();
    entries = stay('a', '2026-12-18', '2026-12-30');
    vi.setSystemTime(new Date(2026, 11, 31, 9));
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));

    expect(
      await screen.findByRole('button', { name: /^31 December, not logged, today$/ })
    ).toBeInTheDocument();
    expect(day(/^30 December, Parents$/)).toBeInTheDocument();
  });

  it('should move on to the new day at midnight while the page stays open', async () => {
    // Fake timers that are already on ignore new options
    vi.useRealTimers();
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      now: new Date(2026, 11, 30, 23, 59),
    });
    render(<TripPage />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(10)));
    expect(day(/^30 December, not logged, today$/)).toBeInTheDocument();

    await act(async () => void (await vi.advanceTimersByTimeAsync(2 * 60_000)));
    expect(day(/^31 December, not logged, today$/)).toBeInTheDocument();
    await act(async () => void (await vi.advanceTimersByTimeAsync(24 * 60 * 60_000)));
    expect(day(/^1 January, not logged, today$/)).toBeInTheDocument();
  });

  it('should drop a selection that is no longer inside the trip', async () => {
    await openTrip();
    await click(day(/^20 January/));
    await click(day(/^24 January/));
    expect(bar().getByText(/20 Jan – 24 Jan/)).toBeInTheDocument();

    trips = [{ ...trip, endDate: '2027-01-22' }];
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^24 January/ })).not.toBeInTheDocument()
    );
    expect(screen.queryByRole('region', { name: 'Selected nights' })).not.toBeInTheDocument();
  });

  it('should warn before replacing a single night', async () => {
    await openTrip();
    await click(day(/^20 December/));
    expect(bar().getByText(/1 night already logged here will be replaced/)).toBeInTheDocument();
  });

  it('should offer to try again when loading fails', async () => {
    const working = global.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({}, 500))
    );
    render(<TripPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your trips');
    vi.stubGlobal('fetch', working);
    await click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Summer' })).toBeInTheDocument();
  });
});

describe('Trip list', () => {
  it('should show the progress and nights of each trip', async () => {
    render(<TripsPage />);
    const link = await screen.findByRole('link', { name: /Summer/ });
    expect(link).toHaveAttribute('href', '/trips/trip-1');
    expect(link).toHaveTextContent('Night 13 of 38');
    expect(link).toHaveTextContent('Parents 9 · In-laws 0');
  });
});

describe('New trip', () => {
  const fill = (name: string, from: string, to: string) => {
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
    fireEvent.change(screen.getByLabelText('First night'), { target: { value: from } });
    fireEvent.change(screen.getByLabelText('Last night'), { target: { value: to } });
  };

  it('should explain wrong dates without sending them', async () => {
    render(<NewTripPage />);
    fill('Summer', '2027-01-02', '2027-01-01');
    await click(screen.getByRole('button', { name: 'Create trip' }));
    expect(screen.getByRole('alert')).toHaveTextContent('cannot be before the first');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('should open the trip after creating it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(trip, 201))
    );
    render(<NewTripPage />);
    fill('Summer', '2026-12-18', '2027-01-24');
    await click(screen.getByRole('button', { name: 'Create trip' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/trips/trip-1'));
  });
});

describe('Location form', () => {
  it('should let a location not count towards the balance', async () => {
    const onSave = vi.fn();
    render(<LocationForm onSave={onSave} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Location Name'), { target: { value: 'Hotel' } });
    await click(screen.getByRole('checkbox', { name: /Counts towards the balance/ }));
    await click(screen.getByRole('button', { name: 'Create' }));
    expect(onSave).toHaveBeenCalledWith('Hotel', '#3b82f6', false);
  });
});
