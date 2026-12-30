import * as React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import DashboardPage from '@/app/(protected)/dashboard/page';

describe('Dashboard default date', () => {
  beforeEach(() => {
    vi.stubGlobal('React', React);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('[]'))
    );
    // Just after local midnight, when it can still be 14 January in UTC
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2024, 0, 15, 0, 30) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('should default to the local day just after midnight', async () => {
    await act(async () => {
      render(<DashboardPage />);
    });

    const input = screen.getByLabelText('Date');
    expect(input).toHaveValue('2024-01-15');
    expect(input).toHaveAttribute('max', '2024-01-15');
  });

  it('should not put the server date in the HTML', () => {
    // The server may be in another timezone, and hydration would keep its date
    const html = renderToString(<DashboardPage />);

    expect(html).not.toMatch(/2024-01-1[45]/);
    expect(html).not.toContain('bg-blue-50');
  });
});
