import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { addDays, countNights, rangeError } from '@/lib/trips';

// Set the location for every night in a range, or clear the nights with a null location
export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const { from, to, locationId } = await request.json();

    const error = rangeError(from, to);
    if (error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    if (locationId !== null && (typeof locationId !== 'string' || !locationId)) {
      return NextResponse.json({ error: 'Location ID is required' }, { status: 400 });
    }

    if (locationId) {
      // Verify the location belongs to the user
      const location = await prisma.location.findFirst({ where: { id: locationId, userId } });
      if (!location) {
        return NextResponse.json({ error: 'Location not found' }, { status: 404 });
      }
    }

    const inRange = { userId, date: { gte: from, lte: to } };
    const entries = await prisma.$transaction(async (tx) => {
      await tx.sleepEntry.deleteMany({ where: inRange });
      if (locationId) {
        await tx.sleepEntry.createMany({
          data: Array.from({ length: countNights(from, to) }, (_, index) => ({
            userId,
            locationId,
            date: addDays(from, index),
          })),
        });
      }
      return tx.sleepEntry.findMany({
        where: inRange,
        include: { location: true },
        orderBy: { date: 'asc' },
      });
    });

    return NextResponse.json(entries);
  } catch (error) {
    console.error('Error saving sleep entries:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
