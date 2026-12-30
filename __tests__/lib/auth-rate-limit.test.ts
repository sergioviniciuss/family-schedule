import { describe, it, expect, beforeEach, vi } from 'vitest';
import bcrypt from 'bcryptjs';

const findUnique = vi.hoisted(() => vi.fn());

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique } },
}));

const PASSWORD = 'correct-password';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

// Reload the module so that every test starts with empty counters
async function loadLogin() {
  vi.resetModules();
  const { authOptions } = await import('@/lib/auth');
  const { authorize } = (authOptions.providers[0] as any).options;
  return (email: string, password: string, ip: string) =>
    authorize({ email, password }, { headers: { 'x-forwarded-for': ip } });
}

describe('Login rate limiting', () => {
  beforeEach(() => {
    findUnique.mockReset();
    findUnique.mockImplementation(async ({ where }: any) => ({
      id: 'user-1',
      email: where.email,
      password: passwordHash,
    }));
  });

  it('should block an account after 10 failures, even from different IPs', async () => {
    const login = await loadLogin();
    for (let i = 0; i < 10; i++) {
      expect(await login('a@example.com', 'wrong', `10.0.0.${i}`)).toBeNull();
    }

    await expect(login('A@example.com', PASSWORD, '10.0.1.1')).rejects.toThrow('RateLimited');
  });

  it('should block an IP after 30 attempts, even on different accounts', async () => {
    const login = await loadLogin();
    for (let i = 0; i < 30; i++) {
      expect(await login(`user${i}@example.com`, 'wrong', '10.0.0.1')).toBeNull();
    }

    await expect(login('b@example.com', PASSWORD, '10.0.0.1')).rejects.toThrow('RateLimited');
  });

  it('should clear the account count after a successful login', async () => {
    const login = await loadLogin();
    for (let i = 0; i < 9; i++) await login('a@example.com', 'wrong', `10.0.0.${i}`);
    expect(await login('a@example.com', PASSWORD, '10.0.1.1')).toMatchObject({ id: 'user-1' });

    expect(await login('a@example.com', 'wrong', '10.0.1.2')).toBeNull();
    expect(await login('a@example.com', PASSWORD, '10.0.1.3')).toMatchObject({ id: 'user-1' });
  });
});
