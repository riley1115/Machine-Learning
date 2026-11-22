// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import type { Alert, Closing, DashboardData } from './types';

const manilaDate = '2026-11-22';
const empty: DashboardData = {
  filters: { start: '2026-11-16', end: manilaDate, booth: null, event: null },
  available: { start: '2026-10-30', end: manilaDate },
  options: { booths: [{ id: 'b1', name: 'Booth 01' }], events: [{ id: 'event', name: 'Market' }] },
  source: 'demo', has_data: false, review_enabled: true,
  kpi: { revenue_centavos: 0, previous_revenue_centavos: 0, paid_sessions: 0, previous_paid_sessions: 0,
    peak: null, cash_discrepancies: 0, cash_severity: {} },
  daily: [], windows: [], heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  cash_recent: [], closings: [], revenue_by_booth: [], revenue_by_event: [], sessions_by_booth: [], popular_packages: [],
  session_variance: { expected_centavos: 0, actual_centavos: 0, by_booth: [], by_employee: [], flagged: [] },
  anomaly_stats: { by_type: {}, by_status: {}, by_severity: {}, scored: 0, insufficient_history: 0 },
  alerts: [],
};

const shift: Closing = {
  id: 's1', method: 'cash', booth: 'Booth 01', occurred_at: '2026-11-22T15:00:00Z', starts_at: '2026-11-22T11:00:00Z',
  ends_at: '2026-11-22T15:00:00Z', expected_centavos: 5000, actual_centavos: null, variance_centavos: null,
  variance_percent: null, status: 'awaiting_count', severity: 'warning', ml_score: null,
  breakdown: { opening: 5000, sales: 0 }, balance_source: null, statement_checked: false, exceptions: [],
};
const alert: Alert = {
  key: 'cash_variance:s2', source_id: 's2', kind: 'cash_variance', severity: 'warning', status: 'pending',
  occurred_at: shift.occurred_at, method: 'cash', booths: ['Booth 01'], employee: 'Ana',
  reason: 'Counted cash differs from the expected drawer balance',
  expected_centavos: 5000, actual_centavos: 0, variance_centavos: -5000, variance_percent: -100,
  reviewer: null, reviewed_at: null, notes: null, repeated: false, ml_score: null, z_score: null, detector_version: '1.0',
};

const respond = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  history.replaceState(null, '', '/analytics');
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', ''); } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open'); } },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('Analytics route', () => {
  it('shows loading then an empty range with no discrepancies', async () => {
    fetchMock.mockResolvedValueOnce(respond(empty));
    render(<App />);
    expect(screen.getByRole('status').textContent).toContain('Loading analytics');
    expect(await screen.findByText('No data for the selected filters.')).toBeTruthy();
    expect(screen.getByText('No cash discrepancies in this range.')).toBeTruthy();
    expect(screen.getByRole('link', { current: 'page' }).getAttribute('href')).toBe('/analytics');
    expect(screen.queryByRole('link', { name: 'Sessions' })).toBeNull();
  });

  it('shows an error and retries without navigation', async () => {
    fetchMock.mockResolvedValueOnce(respond({ detail: 'Database unavailable' }, 503)).mockResolvedValueOnce(respond(empty));
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('Database unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No data for the selected filters.')).toBeTruthy();
  });

  it('applies booth and event together with the selected dates', async () => {
    fetchMock.mockImplementation(async () => respond(empty));
    render(<App />);
    await screen.findByText('No data for the selected filters.');
    fireEvent.click(screen.getByLabelText(/^Date range and filters/));
    fireEvent.change(screen.getByLabelText('Booth', { selector: 'select' }), { target: { value: 'b1' } });
    fireEvent.change(screen.getByLabelText('Event', { selector: 'select' }), { target: { value: 'event' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(fetchMock.mock.lastCall?.[0]).toBe('/api/analytics?start=2026-11-16&end=2026-11-22&booth=b1&event=event'));
  });

  it('opens a missing count with no percentage and confirms an alert using notes', async () => {
    const data = { ...empty, has_data: true, cash_recent: [shift], alerts: [alert] };
    fetchMock.mockImplementation(async (_url, options) => respond(options?.method === 'POST' ? { status: 'confirmed_issue' } : data));
    render(<App />);
    expect(await screen.findByText('Awaiting cash count')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^View Booth 01 cash breakdown/ }));
    const closing = within(screen.getByRole('dialog', { name: 'Cash breakdown' }));
    expect(closing.getByText('Unavailable')).toBeTruthy();
    fireEvent.click(closing.getByRole('button', { name: 'Close details' }));
    fireEvent.click(screen.getByRole('button', { name: 'View or review Cash discrepancy' }));
    const review = within(screen.getByRole('dialog', { name: 'Cash discrepancy' }));
    expect(review.getByText('Insufficient history')).toBeTruthy();
    fireEvent.change(review.getByLabelText('Review outcome'), { target: { value: 'confirmed_issue' } });
    fireEvent.change(review.getByLabelText('Review notes'), { target: { value: 'Drawer recounted' } });
    fireEvent.change(review.getByLabelText('Reviewer access token'), { target: { value: 'test-token' } });
    fireEvent.click(review.getByRole('button', { name: 'Save review' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock.mock.calls.some(([url, options]) => url === '/api/internal/alerts/cash_variance%3As2/review'
      && options?.body === '{"status":"confirmed_issue","notes":"Drawer recounted"}')).toBe(true);
  });
});
