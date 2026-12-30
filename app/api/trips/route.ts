import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { rangeError } from '@/lib/trips';

const MAX_NAME_LENGTH = 100;

interface TripInput {
  name: string;
  startDate: string;
  endDate: string;
}

function parseTrip({ name, startDate, endDate }: Record<string, unknown>): TripInput | string {
  if (typeof name !== 'string' || !name.trim()) return 'Give the trip a name.';
  if (name.trim().length > MAX_NAME_LENGTH) {
    return `Use at most ${MAX_NAME_LENGTH} characters for the name.`;
  }
  return (
    rangeError(startDate, endDate) ?? {
      name: name.trim(),
      startDate: startDate as string,
      endDate: endDate as string,
    }
  );
}

class OverlapError extends Error {}

/**
 * Create a trip, or change the one with the given id, unless it overlaps another.
 * Writing before checking makes SQLite run simultaneous saves one after the other,
 * so two overlapping trips cannot both pass the check.
 */
async function saveTrip(userId: string, input: TripInput, id?: string) {
  return prisma.$transaction(async (tx) => {
    const trip = id
      ? await tx.trip.update({ where: { id }, data: input })
      : await tx.trip.create({ data: { ...input, userId } });
    const overlap = await tx.trip.findFirst({
      where: {
        userId,
        id: { not: trip.id },
        startDate: { lte: trip.endDate },
        endDate: { gte: trip.startDate },
      },
    });
    // Throwing undoes the write
    if (overlap) throw new OverlapError(`These dates overlap with "${overlap.name}".`);
    return trip;
  });
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const trips = await prisma.trip.findMany({
      where: { userId: session.user.id },
      orderBy: { startDate: 'desc' },
    });

    return NextResponse.json(trips);
  } catch (error) {
    console.error('Error fetching trips:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const input = parseTrip(await request.json());
    if (typeof input === 'string') {
      return NextResponse.json({ error: input }, { status: 400 });
    }

    const trip = await saveTrip(session.user.id, input);

    return NextResponse.json(trip, { status: 201 });
  } catch (error) {
    if (error instanceof OverlapError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Error creating trip:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Trip ID is required' }, { status: 400 });
    }

    const input = parseTrip(body);
    if (typeof input === 'string') {
      return NextResponse.json({ error: input }, { status: 400 });
    }

    // Verify the trip belongs to the user
    const existingTrip = await prisma.trip.findFirst({ where: { id, userId: session.user.id } });
    if (!existingTrip) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    const trip = await saveTrip(session.user.id, input, id);

    return NextResponse.json(trip);
  } catch (error) {
    if (error instanceof OverlapError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Error updating trip:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Deleting a trip keeps its nights
export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Trip ID is required' }, { status: 400 });
    }

    const { count } = await prisma.trip.deleteMany({ where: { id, userId: session.user.id } });
    if (count === 0) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting trip:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
