import { describe, it, expect } from 'vitest';
import {
  addDays,
  balanceHint,
  countNights,
  findMissing,
  summarize,
  toNights,
  toStays,
} from '@/lib/trips';

const stay = (locationId: string, from: string, to: string) =>
  Array.from({ length: countNights(from, to) }, (_, i) => ({
    locationId,
    date: addDays(from, i),
  }));

const trip = { startDate: '2030-06-10', endDate: '2030-07-19' };
const homes = [
  { id: 'a', name: 'Parents', countsTowardsBalance: true },
  { id: 'b', name: 'In-laws', countsTowardsBalance: true },
  { id: 'c', name: 'Hotel', countsTowardsBalance: false },
];
const sampleTrip = [
  ...stay('a', '2030-06-10', '2030-06-21'),
  ...stay('b', '2030-06-22', '2030-06-26'),
  ...stay('a', '2030-06-27', '2030-07-03'),
  ...stay('b', '2030-07-04', '2030-07-06'),
  ...stay('a', '2030-07-07', '2030-07-10'),
];

const hint = (
  range: { startDate: string; endDate: string },
  entries: { date: string; locationId: string }[],
  today: string,
  locations = homes
) => balanceHint(locations, summarize(toNights(range, entries, today)));

describe('date helpers', () => {
  it('should cross months, years and leap days', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('should count both the first and last night', () => {
    expect(countNights('2026-01-01', '2026-01-01')).toBe(1);
    expect(countNights('2030-06-10', '2030-07-19')).toBe(40);
  });

  it('should not lose a night when the clocks change', () => {
    expect(countNights('2026-03-28', '2026-03-30')).toBe(3);
    expect(countNights('2026-10-24', '2026-10-26')).toBe(3);
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
  });
});

describe('toNights', () => {
  it('should give one night per day and ignore entries outside the trip', () => {
    const nights = toNights(
      { startDate: '2026-01-01', endDate: '2026-01-03' },
      [
        { date: '2025-12-31', locationId: 'a' },
        { date: '2026-01-02', locationId: 'b' },
      ],
      '2026-01-01'
    );
    expect(nights).toEqual([
      { date: '2026-01-01', locationId: null, status: 'open' },
      { date: '2026-01-02', locationId: 'b', status: 'planned' },
      { date: '2026-01-03', locationId: null, status: 'open' },
    ]);
  });

  it('should mark past nights without a location as missing, but not tonight', () => {
    const nights = toNights({ startDate: '2026-01-01', endDate: '2026-01-02' }, [], '2026-01-02');
    expect(nights.map((night) => night.status)).toEqual(['missing', 'open']);
  });
});

describe('toStays', () => {
  it('should group nights in a row and leave out empty ones', () => {
    const stays = toStays(toNights(trip, sampleTrip, '2030-07-10'));
    expect(stays.map((s) => s.nights)).toEqual([12, 5, 7, 3, 4]);
    expect(stays[2]).toEqual({
      locationId: 'a',
      from: '2030-06-27',
      to: '2030-07-03',
      nights: 7,
      status: 'slept',
    });
  });

  it('should split a stay between slept and planned nights', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-04' };
    const stays = toStays(toNights(range, stay('a', '2026-01-01', '2026-01-04'), '2026-01-02'));
    expect(stays.map((s) => [s.status, s.nights])).toEqual([
      ['slept', 2],
      ['planned', 2],
    ]);
  });
});

describe('findMissing', () => {
  const range = { startDate: '2026-01-01', endDate: '2026-01-10' };

  it('should return the first gap before today', () => {
    const entries = [
      ...stay('a', '2026-01-01', '2026-01-02'),
      ...stay('b', '2026-01-05', '2026-01-05'),
    ];
    expect(findMissing(toNights(range, entries, '2026-01-08'))).toEqual({
      from: '2026-01-03',
      to: '2026-01-04',
    });
  });

  it('should return null when everything until yesterday is logged', () => {
    const entries = stay('a', '2026-01-01', '2026-01-07');
    expect(findMissing(toNights(range, entries, '2026-01-08'))).toBeNull();
  });
});

describe('balanceHint', () => {
  it('should put all remaining nights at the lower home when that is not enough', () => {
    expect(hint(trip, sampleTrip, '2030-07-10')).toBe(
      'To get closest to even, spend all 9 open nights at In-laws. Parents would still have 6 more.'
    );
  });

  it('should split the remaining nights', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-20' };
    expect(hint(range, stay('a', '2026-01-01', '2026-01-06'), '2026-01-06')).toBe(
      'To end even, spend 10 of the 14 open nights at In-laws and 4 at Parents.'
    );
    expect(hint(range, stay('a', '2026-01-01', '2026-01-05'), '2026-01-05')).toBe(
      'To end even, spend 10 of the 15 open nights at In-laws and 5 at Parents.'
    );
    expect(
      hint({ ...range, endDate: '2026-01-19' }, stay('a', '2026-01-01', '2026-01-04'), '2026-01-04')
    ).toBe('To end about even, spend 10 of the 15 open nights at In-laws and 5 at Parents.');
  });

  it('should say how a finished trip ended', () => {
    const entries = [...sampleTrip, ...stay('b', '2030-07-11', '2030-07-19')];
    expect(hint(trip, entries, '2030-12-30')).toBe('The trip ended with 6 more nights at Parents.');
    const even = { startDate: '2026-01-01', endDate: '2026-01-02' };
    const both = [
      ...stay('a', '2026-01-01', '2026-01-01'),
      ...stay('b', '2026-01-02', '2026-01-02'),
    ];
    expect(hint(even, both, '2026-12-30')).toBe('The trip ended exactly even.');
  });

  it('should include planned nights', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-10' };
    const entries = [
      ...stay('a', '2026-01-01', '2026-01-04'),
      ...stay('b', '2026-01-05', '2026-01-06'),
    ];
    expect(hint(range, entries, '2026-01-04')).toBe(
      'Counting your plan, to end even, spend 3 of the 4 open nights at In-laws and 1 at Parents.'
    );
  });

  it('should not suggest spending nights that have passed', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-10' };
    expect(hint(range, stay('a', '2026-01-01', '2026-01-04'), '2026-12-30')).toBe(
      'So far, Parents has 4 more nights. 6 nights are not logged yet.'
    );
  });

  it('should ignore locations that do not count', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-04' };
    expect(hint(range, stay('c', '2026-01-01', '2026-01-02'), '2026-01-02')).toBe(
      'To end even, spend 1 of the 2 open nights at Parents and 1 at In-laws.'
    );
  });

  it('should be empty unless exactly two locations count', () => {
    const range = { startDate: '2026-01-01', endDate: '2026-01-04' };
    expect(hint(range, [], '2026-01-01', homes.slice(0, 1))).toBeNull();
    const three = homes.map((home) => ({ ...home, countsTowardsBalance: true }));
    expect(hint(range, [], '2026-01-01', three)).toBeNull();
  });
});
