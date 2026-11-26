import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import chevron from './assets/91ee5.svg';
import { Heatmap, PeakHours, RankedChart, RevenueTrend } from './charts';
import { count, dateRange, hours, label, methods, money, share } from './format';
import { AlertDetails, Anomalies, AnomalyStats, CashTable, Channels, ClosingDetails, RevenueVariance } from './tables';
import type { Alert, Closing, DashboardData, Filter } from './types';
import './styles.css';

export function parseFilters(search: string | URLSearchParams): Filter {
  const query = new URLSearchParams(search);
  return { start: query.get('start') ?? '', end: query.get('end') ?? '',
    booth: query.get('booth'), event: query.get('event') };
}

export function filterQuery(filters: Filter) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params.size ? '?' + params : '';
}

function Filters({ defaults, data, apply }: { defaults: Filter; data: DashboardData | null; apply: (filter: Filter) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const datesPresent = /^\d{4}-\d{2}-\d{2}$/.test(defaults.start) && /^\d{4}-\d{2}-\d{2}$/.test(defaults.end);
  let display = 'Choose dates and filters';
  if (datesPresent) {
    try { display = dateRange(defaults.start, defaults.end); } catch { /* Invalid URL dates can be reset below. */ }
  }

  function finish(filters: Filter) {
    apply(filters);
    if (menu.current) {
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    finish({ start: String(fields.get('start') ?? ''), end: String(fields.get('end') ?? ''),
      booth: String(fields.get('booth') ?? '') || null, event: String(fields.get('event') ?? '') || null });
  }

  return <details className="filter-menu" ref={menu} onKeyDown={(event) => {
    if (event.key === 'Escape' && menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-label={`Date range and filters, ${display}`}>
      {display}{(defaults.booth || defaults.event) && <span className="filter-dot" aria-hidden="true" />}
      <img alt="" width="12" height="12" src={chevron} />
    </summary>
    <form className="filter-popover card" key={filterQuery(defaults)} onSubmit={submit}>
      <div className="filter-dates">
        <label>From<input type="date" name="start" required defaultValue={defaults.start} /></label>
        <label>To<input type="date" name="end" required defaultValue={defaults.end} /></label>
      </div>
      <label>Booth<select name="booth" defaultValue={defaults.booth ?? ''}>
        <option value="">All booths</option>{data?.options.booths.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select></label>
      {!!data?.options.events.length && <label>Event<select name="event" defaultValue={defaults.event ?? ''}>
        <option value="">All events</option>{data.options.events.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select></label>}
      <div className="form-actions">
        <button className="button" type="button" onClick={() => finish({ start: '', end: '', booth: null, event: null })}>Reset</button>
        <button className="button primary">Apply filters</button>
      </div>
    </form>
  </details>;
}

function changeText(value: number, prior: number) {
  if (prior <= 0) return 'No comparable prior revenue or sessions';
  const change = (value - prior) / prior;
  return `${change >= 0 ? '+' : '−'}${share(Math.abs(change))} vs. previous period`;
}

function Metrics({ kpi, cashClosings }: { kpi?: DashboardData['kpi']; cashClosings?: Closing[] }) {
  const peak = kpi?.peak;
  const severity = Object.entries(kpi?.cash_severity ?? {})
    .map(([key, value]) => `${count(value)} ${label(key).toLowerCase()}`).join(' · ');
  const hasCashCounts = cashClosings?.some((closing) => closing.actual_centavos !== null) ?? true;
  let cashDescription = severity || (kpi?.cash_discrepancies ? 'Counted shifts with a variance' : 'No recorded variance');
  if (cashClosings?.length === 0) cashDescription = 'No cash closing data';
  else if (!hasCashCounts) cashDescription = 'No cash counts recorded';
  const metrics = [
    ['Total revenue', kpi ? money(kpi.revenue_centavos) : '—', kpi ? changeText(kpi.revenue_centavos, kpi.previous_revenue_centavos) : 'Net settled revenue'],
    ['Peak hours', peak ? hours(peak.hour) : '—', peak ? `${share(peak.share)} of paid sessions` : 'No paid sessions'],
    ['Paid sessions', kpi ? count(kpi.paid_sessions) : '—', kpi ? changeText(kpi.paid_sessions, kpi.previous_paid_sessions) : 'Fully paid sessions'],
    ['Cash discrepancies', kpi && hasCashCounts ? count(kpi.cash_discrepancies) : '—', cashDescription],
  ];
  return <dl className="kpi-grid">
    {metrics.map(([title, value, detail]) => <div className="card metric" key={title}>
      <dt>{title}</dt><dd>{value}</dd><p>{detail}</p>
    </div>)}
  </dl>;
}

function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  return <dialog ref={ref} className="card modal" aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="modal-body" onClick={(event) => event.stopPropagation()}>
      <div className="modal-header"><h2 id="dialog-title">{title}</h2>
        <button className="close-button" type="button" onClick={close} aria-label="Close details">×</button>
      </div>
      {children}
    </div>
  </dialog>;
}

type Detail = { type: 'closing'; row: Closing } | { type: 'alert'; row: Alert };

type AnalyticsViewProps = {
  filters: Filter;
  applyFilters: (filters: Filter) => void;
  loadAnalytics: (query: string, signal: AbortSignal) => Promise<DashboardData | null>;
  allowReviews?: boolean;
};

export function AnalyticsView({ filters, applyFilters, loadAnalytics, allowReviews = false }: AnalyticsViewProps) {
  const [result, setResult] = useState<{ query: string; data: DashboardData } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const query = filterQuery(filters);
  const data = result?.query === query && !error ? result.data : null;
  const cashClosings = data?.source === 'live' ? data.closings.filter((closing) => closing.method === 'cash') : undefined;
  const reviewEnabled = allowReviews && (data?.review_enabled ?? false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    async function load() {
      try {
        const dashboard = await loadAnalytics(query, controller.signal);
        if (dashboard && !controller.signal.aborted) setResult({ query, data: dashboard });
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Analytics could not be loaded.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [loadAnalytics, query, revision]);

  const selectClosing = (row: Closing) => setDetail({ type: 'closing', row });
  const selectAlert = (row: Alert) => setDetail({ type: 'alert', row });
  const defaults = { start: filters.start || result?.data.filters.start || '', end: filters.end || result?.data.filters.end || '',
    booth: filters.booth, event: filters.event };
  return <>
    <div className="reference-layout">
      <p className="breadcrumb">Analytics <span aria-hidden="true">/</span> Anomaly detection</p>
      <header className="heading">
        <div><h1 id="analytics-title">Anomaly Detection</h1><p>Track booth performance and investigate unusual revenue and session activity.</p></div>
        <Filters defaults={defaults} data={result?.data ?? null} apply={applyFilters} />
      </header>
      {loading && <p role="status" className="card page-state">Loading analytics…</p>}
      {error && <div className="card page-state" role="alert">
        <p>{error}</p><button className="button" onClick={() => refresh((value) => value + 1)}>Retry</button>
      </div>}
      {!error && !loading && data && !data.has_data && <p className="card page-state" role="status">No data for the selected filters.</p>}
      <Metrics kpi={data?.kpi} cashClosings={cashClosings} />
      {data ? <>
        <div className="reference-charts">
          <RevenueTrend data={data.daily} />
          <PeakHours windows={data.windows} peak={data.kpi.peak} />
        </div>
        <CashTable rows={data.cash_recent} closings={cashClosings} select={selectClosing} />
      </> : <div className="reference-charts" aria-hidden="true">
        <div className="card trend-card" /><div className="card peak-card" />
      </div>}
      <p className="footnote">{data?.source === 'demo' ? 'Demo data · ' : ''}All times in PHT (UTC+8)</p>
    </div>
    {data && <div className="additional">
      <div className="group-grid">
        <RankedChart title="Revenue per booth" data={data.revenue_by_booth} currency />
        <RankedChart title="Sessions per booth" data={data.sessions_by_booth} />
        {data.options.events.length > 0 && <RankedChart title="Revenue per event" data={data.revenue_by_event} currency />}
        <RankedChart title="Popular packages" data={data.popular_packages} packages />
      </div>
      <Heatmap data={data.heatmap} />
      <RevenueVariance data={data.session_variance} inspect={selectAlert} />
      <Channels rows={data.closings} select={selectClosing} />
      <AnomalyStats stats={data.anomaly_stats} />
      <Anomalies rows={data.alerts} inspect={selectAlert} reviewEnabled={reviewEnabled} />
    </div>}
    {detail?.type === 'closing' && <Modal title={`${methods[detail.row.method]} breakdown`} close={() => setDetail(null)}>
      <ClosingDetails row={detail.row} />
    </Modal>}
    {detail?.type === 'alert' && <Modal title={label(detail.row.kind)} close={() => setDetail(null)}>
      <AlertDetails row={detail.row} reviewEnabled={reviewEnabled} saved={() => {
        setDetail(null);
        refresh((value) => value + 1);
      }} />
    </Modal>}
  </>;
}
