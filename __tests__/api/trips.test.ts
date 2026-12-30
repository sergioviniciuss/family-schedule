import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';

const prisma = vi.hoisted(() => {
  const { PrismaClient } = require('@prisma/client');
  return new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL || 'file:./prisma/test.db' } },
  });
});

vi.mock('@/lib/prisma', () => ({ prisma }));
vi.mock('next-auth', () => ({ getServerSession: vi.fn() }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));

import { getServerSession } from 'next-auth';
import { GET, POST, PATCH, DELETE } from '@/app/api/trips/route';
import { PUT } from '@/app/api/sleep-entries/range/route';
import { PATCH as PATCH_LOCATION, POST as POST_LOCATION } from '@/app/api/locations/route';

const request = (method: string, body?: unknown, query = '') =>
  new NextRequest(`http://localhost:3000/api/test${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const january = { name: 'January', startDate: '2026-01-01', endDate: '2026-01-31' };
let userId: string;
let otherId: string;
let home: string;
let otherHome: string;

const signIn = (id: string | null) =>
  vi.mocked(getServerSession).mockResolvedValue(id ? { user: { id } } : null);

beforeEach(async () => {
  await prisma.user.deleteMany();
  const user = await prisma.user.create({ data: { email: 'a@example.com', password: 'x' } });
  const other = await prisma.user.create({ data: { email: 'b@example.com', password: 'x' } });
  userId = user.id;
  otherId = other.id;
  home = (await prisma.location.create({ data: { userId, name: 'Parents' } })).id;
  otherHome = (await prisma.location.create({ data: { userId: otherId, name: 'Other' } })).id;
  signIn(userId);
});

describe('Trips API', () => {
  it('should create, list, change and delete a trip', async () => {
    const created = await POST(request('POST', { ...january, name: ' January ' }));
    expect(created.status).toBe(201);
    const trip = await created.json();
    expect(trip).toMatchObject(january);

    const changed = await PATCH(
      request('PATCH', { ...january, id: trip.id, endDate: '2026-02-02' })
    );
    expect(changed.status).toBe(200);
    expect(await (await GET()).json()).toMatchObject([{ id: trip.id, endDate: '2026-02-02' }]);

    expect((await DELETE(request('DELETE', undefined, `?id=${trip.id}`))).status).toBe(200);
    expect(await (await GET()).json()).toEqual([]);
  });

  it('should keep the nights when a trip is deleted', async () => {
    const trip = await (await POST(request('POST', january))).json();
    await prisma.sleepEntry.create({ data: { userId, locationId: home, date: '2026-01-05' } });
    await DELETE(request('DELETE', undefined, `?id=${trip.id}`));
    expect(await prisma.sleepEntry.count()).toBe(1);
  });

  it.each([
    ['a missing name', { name: '  ' }],
    ['a long name', { name: 'x'.repeat(101) }],
    ['an impossible date', { endDate: '2026-02-30' }],
    ['a date that is not text', { startDate: 5 }],
    ['dates in the wrong order', { endDate: '2025-12-31' }],
    ['more than 366 nights', { endDate: '2027-01-02' }],
  ])('should reject %s', async (_, change) => {
    expect((await POST(request('POST', { ...january, ...change }))).status).toBe(400);
    expect(await prisma.trip.count()).toBe(0);
  });

  it('should reject a trip that shares a night with another', async () => {
    const first = await (await POST(request('POST', january))).json();
    const overlapping = { name: 'Next', startDate: '2026-01-31', endDate: '2026-02-10' };
    expect((await POST(request('POST', overlapping))).status).toBe(409);

    const next = await POST(request('POST', { ...overlapping, startDate: '2026-02-01' }));
    expect(next.status).toBe(201);
    const { id } = await next.json();
    expect((await PATCH(request('PATCH', { ...overlapping, id }))).status).toBe(409);
    expect((await PATCH(request('PATCH', { ...january, id: first.id, name: 'New' }))).status).toBe(
      200
    );
  });

  it('should save only one of two overlapping trips sent at the same time', async () => {
    const created = await Promise.all([
      POST(request('POST', january)),
      POST(request('POST', { ...january, name: 'Copy' })),
    ]);
    expect(created.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.trip.count()).toBe(1);
  });

  it('should keep the old dates when two changes at the same time would overlap', async () => {
    const add = async (startDate: string, endDate: string) =>
      (await POST(request('POST', { name: startDate, startDate, endDate }))).json();
    const first = await add('2026-03-01', '2026-03-05');
    const second = await add('2026-03-20', '2026-03-25');
    const changed = await Promise.all([
      PATCH(request('PATCH', { ...first, endDate: '2026-03-12' })),
      PATCH(request('PATCH', { ...second, startDate: '2026-03-10' })),
    ]);
    expect(changed.map((response) => response.status).sort()).toEqual([200, 409]);
    const [later, earlier] = await (await GET()).json();
    expect(earlier.endDate < later.startDate).toBe(true);
  });

  it('should keep trips private to their owner', async () => {
    const trip = await (await POST(request('POST', january))).json();
    signIn(otherId);
    expect(await (await GET()).json()).toEqual([]);
    expect((await PATCH(request('PATCH', { ...january, id: trip.id }))).status).toBe(404);
    expect((await DELETE(request('DELETE', undefined, `?id=${trip.id}`))).status).toBe(404);
    expect((await POST(request('POST', january))).status).toBe(201);
    expect(await prisma.trip.count()).toBe(2);
  });

  it('should require a session', async () => {
    signIn(null);
    const responses = [
      await GET(),
      await POST(request('POST', january)),
      await PATCH(request('PATCH', january)),
      await DELETE(request('DELETE', undefined, '?id=x')),
      await PUT(request('PUT', { from: '2026-01-01', to: '2026-01-02', locationId: home })),
    ];
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
  });
});

describe('Sleep entry range API', () => {
  const put = (from: unknown, to: unknown, locationId: unknown) =>
    PUT(request('PUT', { from, to, locationId }));
  const saved = async () =>
    (await prisma.sleepEntry.findMany({ where: { userId }, orderBy: { date: 'asc' } })).map(
      (entry: { date: string; locationId: string }) => [entry.date, entry.locationId]
    );

  afterEach(async () => {
    await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_insert');
  });

  it('should save every night across a year change', async () => {
    const response = await put('2025-12-30', '2026-01-02', home);
    expect(response.status).toBe(200);
    expect((await response.json()).map((entry: { date: string }) => entry.date)).toEqual([
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
    ]);
    expect(await saved()).toHaveLength(4);
  });

  it('should replace only the nights in the range', async () => {
    const hotel = (await prisma.location.create({ data: { userId, name: 'Hotel' } })).id;
    await put('2026-01-01', '2026-01-04', home);
    await put('2026-01-02', '2026-01-03', hotel);
    expect(await saved()).toEqual([
      ['2026-01-01', home],
      ['2026-01-02', hotel],
      ['2026-01-03', hotel],
      ['2026-01-04', home],
    ]);
  });

  it('should clear nights without touching other users', async () => {
    await prisma.sleepEntry.create({
      data: { userId: otherId, locationId: otherHome, date: '2026-01-02' },
    });
    await put('2026-01-01', '2026-01-03', home);
    expect((await put('2026-01-02', '2026-01-03', null)).status).toBe(200);
    expect(await saved()).toEqual([['2026-01-01', home]]);
    expect(await prisma.sleepEntry.count({ where: { userId: otherId } })).toBe(1);
  });

  it('should keep the old nights when saving fails halfway', async () => {
    const hotel = (await prisma.location.create({ data: { userId, name: 'Hotel' } })).id;
    await put('2026-01-01', '2026-01-03', home);
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER fail_insert BEFORE INSERT ON SleepEntry WHEN NEW.date = '2026-01-03'
       BEGIN SELECT RAISE(ABORT, 'test failure'); END`
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await put('2026-01-01', '2026-01-03', hotel)).status).toBe(500);
    log.mockRestore();
    expect((await saved()).map(([, id]: string[]) => id)).toEqual([home, home, home]);
  });

  it('should reject a location of another user', async () => {
    expect((await put('2026-01-01', '2026-01-02', otherHome)).status).toBe(404);
    expect(await prisma.sleepEntry.count()).toBe(0);
  });

  it.each([
    ['an impossible date', '2026-02-01', '2026-02-30'],
    ['the wrong order', '2026-01-02', '2026-01-01'],
    ['more than 366 nights', '2026-01-01', '2027-01-02'],
    ['a date that is not text', 5, '2026-01-01'],
  ])('should reject %s', async (_, from, to) => {
    expect((await put(from, to, home)).status).toBe(400);
  });

  it('should not clear nights when the location is left out', async () => {
    expect((await put('2026-01-01', '2026-01-02', undefined)).status).toBe(400);
  });
});

describe('Location balance setting', () => {
  it('should be on by default and can be changed', async () => {
    const created = await (await POST_LOCATION(request('POST', { name: 'Home' }))).json();
    expect(created.countsTowardsBalance).toBe(true);

    const hotel = await POST_LOCATION(
      request('POST', { name: 'Hotel', countsTowardsBalance: false })
    );
    expect((await hotel.json()).countsTowardsBalance).toBe(false);

    const off = await PATCH_LOCATION(request('PATCH', { id: home, countsTowardsBalance: false }));
    expect(await off.json()).toMatchObject({ name: 'Parents', countsTowardsBalance: false });
    expect(
      (await PATCH_LOCATION(request('PATCH', { id: home, countsTowardsBalance: 'no' }))).status
    ).toBe(400);
  });
});
