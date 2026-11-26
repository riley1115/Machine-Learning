import { useState } from 'react';
import type { FormEvent } from 'react';

import { count, label, manilaTime, methods, money } from './format';
import type { Alert, Closing, DashboardData, GroupedVariance, Method } from './types';
import { Badge, Panel, Table, Variance } from './ui';

export function CashTable({ rows, closings, select }: { rows: Closing[]; closings?: Closing[]; select: (row: Closing) => void }) {
  const discrepancies = rows.filter((row) => row.variance_centavos !== null).length;
  const hasCashCounts = closings?.some((row) => row.actual_centavos !== null) ?? true;
  return <Panel title="Cash discrepancies" description="Counted cash compared with the shift balance" className="cash-card"
    side={hasCashCounts && <span className="badge">{count(discrepancies)} {discrepancies === 1 ? 'discrepancy' : 'discrepancies'}</span>}>
    {rows.length ? <Table caption="Cash discrepancies by shift" headers={['Booth', 'Shift closing (PHT)', 'Expected cash', 'Actual cash', 'Variance', 'Severity']}
      className="cash-table">
      {rows.map((row) => <tr key={row.id}>
        <td><button className="text-button" onClick={() => select(row)} aria-label={`View ${row.booth} cash breakdown for ${manilaTime(row.occurred_at)}`}>{row.booth}</button></td>
        <td>{manilaTime(row.occurred_at)}</td><td>{money(row.expected_centavos)}</td>
        <td>{row.actual_centavos === null ? <Badge value={row.status} /> : money(row.actual_centavos)}</td>
        <td><Variance value={row.variance_centavos} describe /></td>
        <td>{row.severity ? <Badge value={row.severity} /> : '—'}</td>
      </tr>)}
    </Table> : <p className="empty-state">{closings?.length === 0 ? 'No cash closing data for this range.' : 'No cash discrepancies in this range.'}</p>}
  </Panel>;
}

export function Channels({ rows, select }: { rows: Closing[]; select: (row: Closing) => void }) {
  const [method, setMethod] = useState<Method | ''>('');
  const visible = method ? rows.filter((row) => row.method === method) : rows;
  return <Panel title="Channel reconciliation" description="Physical drawers and shared wallet or bank accounts by closing period"
    side={<label className="inline-label">Channel<select value={method} onChange={(event) => setMethod(event.target.value as Method | '')}>
      <option value="">All channels</option>{(Object.keys(methods) as Method[]).map((key) => <option value={key} key={key}>{methods[key]}</option>)}
    </select></label>}>
    {visible.length ? <Table caption="Closing balances by channel and period" className="long-table"
      headers={['Channel', 'Closing period (PHT)', 'Expected', 'Actual', 'Variance', 'Status', '']}>
      {visible.map((row) => <tr key={row.method + row.id}>
        <td><strong>{methods[row.method]}</strong>{row.booth && <small className="cell-detail">{row.booth}</small>}</td>
        <td>{manilaTime(row.occurred_at)}</td><td>{money(row.expected_centavos)}</td><td>{money(row.actual_centavos)}</td>
        <td><Variance value={row.variance_centavos} /></td><td><Badge value={row.status} /></td>
        <td><button className="text-button" onClick={() => select(row)}>Breakdown</button></td>
      </tr>)}
    </Table> : <p className="empty-state">No closing periods for these filters.</p>}
  </Panel>;
}

function VarianceGroup({ title, rows }: { title: string; rows: GroupedVariance[] }) {
  return <div><h3>{title}</h3>
    {rows.length ? <Table caption={title} headers={['Name', 'Expected', 'Recorded', 'Variance']}>
      {rows.map((row, index) => <tr key={index}>
        <td>{row.name}</td><td>{money(row.expected_centavos)}</td><td>{money(row.actual_centavos)}</td>
        <td><Variance value={row.variance_centavos} /></td>
      </tr>)}
    </Table> : <p className="empty-state">No completed sessions.</p>}
  </div>;
}

export function RevenueVariance({ data, inspect }: { data: DashboardData['session_variance']; inspect: (alert: Alert) => void }) {
  return <Panel title="Revenue variance" description="Completed sessions recorded in the selected dates and their lifetime net payments">
    <div className="variance-summary">
      <div><span>Total expected</span><strong>{money(data.expected_centavos)}</strong></div>
      <div><span>Total recorded</span><strong>{money(data.actual_centavos)}</strong></div>
      <div><span>Signed variance</span><strong><Variance value={data.actual_centavos - data.expected_centavos} /></strong></div>
    </div>
    <div className="group-grid">
      <VarianceGroup title="Variance per booth" rows={data.by_booth} />
      <VarianceGroup title="Variance per employee" rows={data.by_employee} />
    </div>
    <h3>Flagged sessions</h3>
    {data.flagged.length ? <Table caption="Flagged session drill-down" className="long-table"
      headers={['Session or transaction ID', 'Issue', 'Employee', 'Expected', 'Recorded', 'Variance']}>
      {data.flagged.map((item) => <tr key={item.key}>
        <td><button className="text-button" onClick={() => inspect(item)}>{item.source_id}</button></td>
        <td>{label(item.kind)}</td><td>{item.employee ?? '—'}</td><td>{money(item.expected_centavos)}</td>
        <td>{money(item.actual_centavos)}</td><td><Variance value={item.variance_centavos} /></td>
      </tr>)}
    </Table> : <p className="empty-state">No flagged sessions.</p>}
  </Panel>;
}

export function AnomalyStats({ stats }: { stats: DashboardData['anomaly_stats'] }) {
  function breakdown(title: string, data: Record<string, number>) {
    return <div><h3>{title}</h3><dl className="stats-list">
      {Object.entries(data).map(([key, value]) => <div key={key}><dt>{label(key)}</dt><dd>{count(value)}</dd></div>)}
      {!Object.keys(data).length && <div><dt>No alerts</dt><dd>0</dd></div>}
    </dl></div>;
  }
  return <Panel title="Anomaly statistics">
    <div className="stats-grid">
      {breakdown('By type', stats.by_type)}
      {breakdown('By severity', { info: 0, warning: 0, critical: 0, ...stats.by_severity })}
      {breakdown('By review status', { pending: 0, resolved: 0, confirmed_issue: 0, ...stats.by_status })}
      {breakdown('Isolation Forest', { 'Scored': stats.scored, 'Insufficient history': stats.insufficient_history })}
    </div>
  </Panel>;
}

export function Anomalies({ rows, inspect, reviewEnabled }: { rows: Alert[]; inspect: (alert: Alert) => void; reviewEnabled: boolean }) {
  return <Panel title="Anomalies" description="Prioritized by severity and Isolation Forest score where available">
    {rows.length ? <Table caption="Anomaly alerts and review status" className="long-table"
      headers={['Alert', 'Booth / channel', 'Occurred (PHT)', 'Variance', 'Severity', 'Review status', '']}>
      {rows.map((item) => <tr key={item.key}>
        <td><strong>{label(item.kind)}</strong>{item.repeated && <small className="cell-detail">Repeated discrepancy</small>}</td>
        <td>{item.method && item.method !== 'cash' ? methods[item.method] : item.booths.join(', ') || '—'}</td>
        <td>{manilaTime(item.occurred_at)}</td><td><Variance value={item.variance_centavos} /></td>
        <td><Badge value={item.severity} /></td><td><Badge value={item.status} /></td>
        <td><button className="text-button" onClick={() => inspect(item)} aria-label={`${reviewEnabled ? 'View or review' : 'View'} ${label(item.kind)}`}>Details</button></td>
      </tr>)}
    </Table> : <p className="empty-state">No anomalies for these filters.</p>}
  </Panel>;
}

export function ClosingDetails({ row }: { row: Closing }) {
  const variance = row.variance_centavos;
  return <>
    <p className="dialog-description">{row.booth ? row.booth + ' · ' : ''}{manilaTime(row.starts_at)} – {manilaTime(row.ends_at)} PHT</p>
    <Badge value={row.status} />
    <dl className="detail-amounts">
      {Object.entries(row.breakdown).map(([key, value]) => <div key={key}>
        <dt>{key === 'opening' && row.method === 'cash' ? 'Opening float' : label(key)}</dt><dd>{money(value)}</dd>
      </div>)}
      <div className="detail-total"><dt>Expected</dt><dd>{money(row.expected_centavos)}</dd></div>
      <div><dt>Actual{row.balance_source ? ` (${row.balance_source})` : ''}</dt><dd>{money(row.actual_centavos)}</dd></div>
      <div><dt>Signed variance</dt><dd><Variance value={variance} describe /></dd></div>
      <div><dt>Variance percentage</dt><dd>{row.variance_percent === null ? 'Unavailable' : `${row.variance_percent}%`}</dd></div>
      {variance !== null && variance !== 0 && <div><dt>Isolation Forest</dt><dd>{row.ml_score?.toFixed(3) ?? 'Insufficient history'}</dd></div>}
    </dl>
    {row.method !== 'cash' && <div>
      <h3>Statement matching</h3>
      {row.exceptions.length ? <Table caption="Statement-match exceptions" headers={['Exception', 'Reference', 'Recorded', 'Statement', 'Variance']}>
        {row.exceptions.map((item) => <tr key={item.kind + item.source_id}>
          <td>{label(item.kind)}</td><td>{item.reference ?? '—'}</td><td>{money(item.expected_centavos)}</td>
          <td>{money(item.actual_centavos)}</td><td><Variance value={item.variance_centavos} /></td>
        </tr>)}
      </Table> : <p className="dialog-description">{row.statement_checked ? 'No statement exceptions.' : 'No statement imported for this period.'}</p>}
    </div>}
  </>;
}

export function AlertDetails({ row, reviewEnabled, saved }: { row: Alert; reviewEnabled: boolean; saved: () => void }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/internal/alerts/${encodeURIComponent(row.key)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${String(input.get('token')).trim()}` },
        body: JSON.stringify({ status: input.get('status'), notes: String(input.get('notes')).trim() }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(typeof body?.detail === 'string' ? body.detail : 'Review could not be saved.');
      }
      saved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Review could not be saved.');
    } finally {
      setSaving(false);
    }
  }
  return <>
    <p className="dialog-description">{row.reason}</p>
    <div className="badge-row"><Badge value={row.severity} /><Badge value={row.status} /></div>
    <dl className="detail-amounts">
      <div><dt>Occurred (PHT)</dt><dd>{manilaTime(row.occurred_at)}</dd></div>
      {row.booths.length > 0 && <div><dt>Booth</dt><dd>{row.booths.join(', ')}</dd></div>}
      {row.method && <div><dt>Channel</dt><dd>{methods[row.method]}</dd></div>}
      {row.employee && <div><dt>Employee</dt><dd>{row.employee}</dd></div>}
      {row.source_id && <div><dt>Source ID</dt><dd>{row.source_id}</dd></div>}
      {row.reference && <div><dt>Reference</dt><dd>{row.reference}</dd></div>}
      <div><dt>Expected</dt><dd>{money(row.expected_centavos)}</dd></div>
      <div><dt>Actual</dt><dd>{money(row.actual_centavos)}</dd></div>
      <div><dt>Signed variance</dt><dd><Variance value={row.variance_centavos} /></dd></div>
      <div><dt>Variance percentage</dt><dd>{row.variance_percent === null ? 'Unavailable' : `${row.variance_percent}%`}</dd></div>
      {(row.kind === 'cash_variance' || row.kind === 'wallet_variance') && <div><dt>Isolation Forest</dt><dd>{row.ml_score?.toFixed(3) ?? 'Insufficient history'}</dd></div>}
      {row.z_score !== null && <div><dt>Rolling z-score</dt><dd>{row.z_score.toFixed(2)}</dd></div>}
      <div><dt>Detector version</dt><dd>{row.detector_version}</dd></div>
      {row.reviewer && <div><dt>Reviewed by</dt><dd>{row.reviewer} · {manilaTime(row.reviewed_at)}</dd></div>}
      {row.notes && <div><dt>Review notes</dt><dd>{row.notes}</dd></div>}
    </dl>
    {reviewEnabled ? <form className="review-form" onSubmit={submit}>
      <label>Review outcome<select name="status" defaultValue={row.status === 'pending' ? 'resolved' : row.status}>
        <option value="resolved">Resolve</option><option value="confirmed_issue">Confirm issue</option>
      </select></label>
      <label>Review notes<textarea name="notes" required maxLength={2000} defaultValue={row.notes ?? ''} /></label>
      <label>Reviewer access token<input required type="password" name="token" autoComplete="off" /></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save review'}</button>
    </form> : <p className="dialog-description">Reviewer access is disabled on this server.</p>}
  </>;
}
