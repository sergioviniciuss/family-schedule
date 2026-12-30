import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';

const testPrisma = vi.hoisted(() => {
  const { PrismaClient } = require('@prisma/client');
  return new PrismaClient({
    datasources: {
      db: {
        url: process.env.DATABASE_URL || 'file:./prisma/test.db',
      },
    },
  });
});

vi.mock('@/lib/prisma', () => ({
  prisma: testPrisma,
}));

// Reload the route so that every test starts with empty counters
async function loadRegister() {
  vi.resetModules();
  const { POST } = await import('@/app/api/auth/register/route');
  return (body: object, ip: string) =>
    POST(
      new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'x-forwarded-for': ip },
        body: JSON.stringify(body),
      })
    );
}

describe('Register API', () => {
  beforeEach(async () => {
    await testPrisma.user.deleteMany();
  });

  it('should create a user with the default locations', async () => {
    const register = await loadRegister();
    const response = await register(
      { email: 'a@example.com', password: 'password123' },
      '10.0.0.1'
    );

    expect(response.status).toBe(201);
    expect(await testPrisma.location.count()).toBe(2);
  });

  it('should block an IP after 5 attempts in an hour', async () => {
    const register = await loadRegister();
    for (let i = 0; i < 5; i++) {
      const response = await register(
        { email: `user${i}@example.com`, password: 'password123' },
        '10.0.0.1'
      );
      expect(response.status).toBe(201);
    }

    const blocked = await register({ email: 'b@example.com', password: 'password123' }, '10.0.0.1');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect(await testPrisma.user.count()).toBe(5);

    const other = await register({ email: 'b@example.com', password: 'password123' }, '10.0.0.2');
    expect(other.status).toBe(201);
  });

  it('should not count invalid input as an attempt', async () => {
    const register = await loadRegister();
    for (let i = 0; i < 6; i++) {
      expect((await register({ email: 'bad', password: 'password123' }, '10.0.0.1')).status).toBe(
        400
      );
    }

    const response = await register(
      { email: 'a@example.com', password: 'password123' },
      '10.0.0.1'
    );
    expect(response.status).toBe(201);
  });
});
