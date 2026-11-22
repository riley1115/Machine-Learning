import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import { axisMoney, count, hours, money, share, shortDate } from './format';
import type { Daily, Metric, WindowShare } from './types';
import { Panel } from './ui';

const tick = { fill: '#6b7280', fontSize: 10 };
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function RevenueTrend({ data }: { data: Daily[] }) {
  const active = data.filter((point) => point.activity);
  const high = active.reduce<Daily | null>((top, point) => !top || point.net_centavos > top.net_centavos ? point : top, null);
  const flagged = data.filter((point) => point.flagged).length;
  const scoring = data.some((point) => point.history === 'scored');
  const constant = data.some((point) => point.history === 'constant_baseline');
  const description = !high ? 'No settled transactions in this range.'
    : `Daily net revenue · ${scoring ? 'Asia/Manila' : constant ? 'Constant revenue baseline' : 'Insufficient history'}`;
  return <Panel title="Revenue trend" description={description} className="trend-card"
    side={flagged > 0 && <span className="badge critical">{flagged} flagged {flagged === 1 ? 'day' : 'days'}</span>}>
    {high ? <div className="trend-plot" role="group" aria-label="Daily net revenue by Manila date">
      <p className="sr-only">Net revenue across {count(active.length)} days. Highest recorded day was {shortDate(high.date)} at {money(high.net_centavos)}.</p>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} accessibilityLayer margin={{ top: 4, right: 14, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="date" tickFormatter={shortDate} tick={tick} tickLine={false} axisLine={false} minTickGap={12} />
          <YAxis width={39} tickFormatter={axisMoney} tick={tick} tickLine={false} axisLine={false} tickCount={4} />
          <Tooltip labelFormatter={(value) => shortDate(String(value))} formatter={(value) => money(Number(value))} />
          <Line type="linear" name="Net revenue" dataKey="net_centavos" stroke="#111827" strokeWidth={2} isAnimationActive={false}
            dot={data.length <= 31 ? ({ cx, cy, payload }) => <circle key={payload.date} cx={cx} cy={cy} r={3}
              fill={payload.flagged ? '#b91c1c' : 'white'} stroke={payload.flagged ? '#b91c1c' : '#111827'} strokeWidth={1.5} /> : false} />
        </LineChart>
      </ResponsiveContainer>
    </div> : <p className="empty-state">No revenue data.</p>}
  </Panel>;
}

export function PeakHours({ windows, peak }: { windows: WindowShare[]; peak: WindowShare | null }) {
  const active = windows.filter((row) => row.count > 0);
  return <Panel title="Peak hours" description="Share of paid sessions by time window" className="peak-card">
    {peak && active.length ? <ul className="peak-list" aria-label="Two-hour windows with paid sessions">
      {active.map((row) => <li className={row.hour === peak.hour ? 'busy' : ''} key={row.hour}>
        <span>{hours(row.hour)}</span>
        <span aria-hidden="true" className="peak-track"><span style={{ width: `${100 * row.count / peak.count}%` }} /></span>
        <strong>{share(row.share)}</strong>
        <span className="sr-only">, {count(row.count)} paid sessions</span>
      </li>)}
    </ul> : <p className="empty-state">No paid sessions.</p>}
  </Panel>;
}

export function RankedChart({ title, data, currency = false, packages = false }: {
  title: string; data: Metric[]; currency?: boolean; packages?: boolean;
}) {
  return <Panel title={title}>
    {!data.length ? <p className="empty-state">No data for these filters.</p>
      : packages ? <ol className="ranked-packages">{data.map((row) => <li key={row.id}>
        <div><strong>{row.name}</strong><span>{count(row.value)} · {share(row.share ?? 0)}</span></div>
        <div className="peak-track" aria-hidden="true"><span style={{ width: `${(row.share ?? 0) * 100}%` }} /></div>
      </li>)}</ol>
      : <div className="rank-plot" role="group" aria-label={title} style={{ height: Math.max(150, Math.min(380, data.length * 36 + 50)) }}>
        <p className="sr-only">{data[0].name} leads with {currency ? money(data[0].value) : count(data[0].value) + ' paid sessions'}.</p>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} accessibilityLayer layout="vertical" margin={{ top: 5, right: 14, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="#e5e7eb" />
            <XAxis type="number" tick={tick} tickFormatter={currency ? axisMoney : count} allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={116} tick={tick} tickLine={false} axisLine={false} />
            <Tooltip formatter={(value) => currency ? money(Number(value)) : count(Number(value))} />
            <Bar dataKey="value" name={currency ? 'Net revenue' : 'Paid sessions'} fill="#374151" maxBarSize={19} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>}
  </Panel>;
}

export function Heatmap({ data }: { data: number[][] }) {
  const max = Math.max(1, ...data.flat());
  return <Panel title="Peak-hours heatmap" description="Paid sessions by weekday and Manila hour">
    <div className="table-scroll" role="region" aria-label="Manila paid session heatmap" tabIndex={0}>
      <table className="heatmap"><caption className="sr-only">Paid sessions by weekday and hour</caption>
        <thead><tr><th scope="col">Day</th>{Array.from({ length: 24 }, (_, hour) => <th scope="col" key={hour}>{String(hour).padStart(2, '0')}</th>)}</tr></thead>
        <tbody>{data.map((row, index) => <tr key={weekdays[index]}>
          <th scope="row">{weekdays[index]}</th>
          {row.map((value, hour) => <td key={hour} title={`${weekdays[index]} ${hour}:00 · ${value} paid sessions`}
            style={{ backgroundColor: value ? `rgba(17, 24, 39, ${0.14 + 0.81 * value / max})` : '#f3f4f6',
              color: value / max > 0.5 ? '#fff' : '#111827' }}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </Panel>;
}
