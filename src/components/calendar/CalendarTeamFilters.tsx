export type CalendarConnectionFilter = 'all' | 'connected' | 'pending' | 'reauth';

export function CalendarTeamFilters({
  query, onQueryChange, filter, onFilterChange, counts,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  filter: CalendarConnectionFilter;
  onFilterChange: (value: CalendarConnectionFilter) => void;
  counts: Record<CalendarConnectionFilter, number>;
}) {
  const options: Array<{ id: CalendarConnectionFilter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'connected', label: 'Conectados' },
    { id: 'pending', label: 'Sem calendário' },
    { id: 'reauth', label: 'Reconexão necessária' },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="relative block min-w-0 sm:w-64">
        <span className="sr-only">Buscar colaborador</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="8.75" cy="8.75" r="5.75" stroke="currentColor" strokeWidth="1.5" /><path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Buscar colaborador..." className="min-h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-300 focus:ring-2 focus:ring-emerald-100" />
      </label>
      <div role="group" aria-label="Filtrar colaboradores por integração" className="flex min-h-10 max-w-full flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
        {options.map((option) => <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => onFilterChange(option.id)} className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${filter === option.id ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
          {option.label}<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${filter === option.id ? 'bg-emerald-50 text-emerald-700' : 'text-slate-400'}`}>{counts[option.id]}</span>
        </button>)}
      </div>
    </div>
  );
}
