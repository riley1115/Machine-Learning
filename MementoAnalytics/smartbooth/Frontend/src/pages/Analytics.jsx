import { useSearchParams } from 'react-router-dom';

import { AnalyticsView, filterQuery, parseFilters } from '../../../../frontend/src/AnalyticsView';
import { api } from '../services/api';

function loadAnalytics(query, signal) {
  return api.get('/analytics' + query, { signal });
}

export default function Analytics() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFilters(searchParams);

  function applyFilters(next) {
    const query = filterQuery(next);
    if (query !== filterQuery(filters)) setSearchParams(query);
  }

  return <div className="memento-analytics">
    <section className="workspace" aria-labelledby="analytics-title">
      <AnalyticsView filters={filters} applyFilters={applyFilters} loadAnalytics={loadAnalytics} />
    </section>
  </div>;
}
