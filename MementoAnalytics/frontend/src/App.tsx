import { useEffect, useState } from 'react';

import { AnalyticsView, filterQuery, parseFilters } from './AnalyticsView';
import type { DashboardData, Filter } from './types';
import { Sidebar } from './ui';

async function loadAnalytics(query: string, signal: AbortSignal): Promise<DashboardData> {
  const response = await fetch('/api/analytics' + query, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : 'Analytics could not be loaded.');
  }
  return response.json();
}

export function App() {
  const [filters, setFilters] = useState(() => parseFilters(window.location.search));
  useEffect(() => {
    const restore = () => setFilters(parseFilters(window.location.search));
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  function applyFilters(next: Filter) {
    const path = '/analytics' + filterQuery(next);
    if (path !== window.location.pathname + window.location.search) window.history.pushState(null, '', path);
    setFilters(next);
  }

  return <div className="memento-analytics">
    <div className="layout">
      <Sidebar />
      <main className="workspace" id="analytics-content">
        <AnalyticsView filters={filters} applyFilters={applyFilters} loadAnalytics={loadAnalytics} allowReviews />
      </main>
    </div>
  </div>;
}
