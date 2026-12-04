import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarTeamFilters } from '../src/components/calendar/CalendarTeamFilters.tsx';

test('filters describe the inactive-connection group without changing real counts', () => {
  const html = renderToStaticMarkup(createElement(CalendarTeamFilters, {
    query: '', onQueryChange() {}, filter: 'pending', onFilterChange() {},
    counts: { all: 12, connected: 8, pending: 3, reauth: 1 },
  }));

  assert.match(html, /Sem calendário/u);
  assert.doesNotMatch(html, /Pendentes/u);
  assert.ok(html.includes('aria-pressed="true"'));
  assert.match(html, /Reconexão necessária/u);
  assert.match(html, /4/u);
  assert.match(html, /Buscar colaborador/u);
});
