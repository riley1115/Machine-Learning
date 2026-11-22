import type { Method } from './types';

const dateOptions: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Manila', month: 'short', day: 'numeric' };
const clock = new Intl.DateTimeFormat('en-PH', { ...dateOptions, hour: 'numeric', minute: '2-digit', hour12: true });
const dates = new Intl.DateTimeFormat('en-PH', dateOptions);
const range = new Intl.DateTimeFormat('en-PH', { ...dateOptions, year: 'numeric' });
const formatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', currencyDisplay: 'narrowSymbol' });
const compact = new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 });
const integers = new Intl.NumberFormat('en-PH');
const asDate = (date: string) => new Date(date + 'T00:00:00+08:00');

export const shortDate = (date: string) => dates.format(asDate(date));
export const dateRange = (start: string, end: string) => range.formatRange(asDate(start), asDate(end));
export const manilaTime = (instant: string | null) => instant ? clock.format(new Date(instant)) : '—';
export const money = (centavos: number | null) => centavos === null ? '—' : formatter.format(centavos / 100);
export const axisMoney = (value: number) => (value < 0 ? '−' : '') + '₱' + compact.format(Math.abs(value) / 100).toLowerCase();
export const count = (value: number) => integers.format(value);
export const share = (ratio: number) => new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 1 }).format(ratio);
export const methods: Record<Method, string> = { cash: 'Cash', gcash: 'GCash', maya: 'Maya', bdo: 'BDO', gotyme: 'GoTyme' };

function hourLabel(hour: number) {
  return [String(hour % 12 || 12), hour % 24 < 12 ? 'AM' : 'PM'];
}

export function hours(hour: number) {
  const [start, period] = hourLabel(hour);
  const [end, endPeriod] = hourLabel(hour + 2);
  return period === endPeriod ? `${start}–${end} ${period}` : `${start} ${period}–${end} ${endPeriod}`;
}

export function delta(value: number | null) {
  if (value === null) return '—';
  return (value < 0 ? '−' : value > 0 ? '+' : '') + money(Math.abs(value));
}

export const labels: Record<string, string> = {
  info: 'Info', warning: 'Warning', critical: 'Critical', pending: 'Pending',
  resolved: 'Resolved', confirmed_issue: 'Confirmed issue', balanced: 'Balanced', shortage: 'Shortage',
  overage: 'Overage', awaiting_count: 'Awaiting cash count', awaiting_balance: 'Awaiting closing balance',
  missing_payment: 'No payment', underpaid: 'Underpaid session', overpaid: 'Overpaid session',
  unapproved_void: 'Unapproved void', duplicate_reference: 'Duplicate reference', cash_variance: 'Cash discrepancy',
  wallet_variance: 'Channel discrepancy', missing_cash_count: 'Missing cash count', missing_channel_balance: 'Missing closing balance',
  missing_statement_row: 'Missing statement row', unmatched_statement_credit: 'Unmatched statement credit',
  statement_amount_mismatch: 'Statement amount mismatch', daily_revenue_anomaly: 'Daily revenue anomaly',
  opening: 'Opening balance', sales: 'Settled sales', refunds: 'Completed refunds', cash_added: 'Cash added',
  cash_removed: 'Cash removed', transfers_in: 'Transfers in', transfers_out: 'Transfers out', fees: 'Fees',
};
export const label = (key: string) => labels[key] ?? key;
