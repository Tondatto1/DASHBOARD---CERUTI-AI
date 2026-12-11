import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, List, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { groupCalendarEventsByDate } from '../../calendar/events-presentation';
import { calendarDateKey, calendarMonthDates, safeCalendarSourceColor } from '../../calendar/grid';
import type { CalendarEventDTO } from '../../calendar/types';
import type { CalendarPeriod } from '../../calendar/ranges';
import { CalendarEventGroup } from './CalendarEventGroup';
import { CalendarGridView } from './CalendarGridView';
import { CalendarPeriodNavigation } from './CalendarPeriodNavigation';

type CalendarViewMode = 'list' | 'calendar';

export function filterCalendarEventsBySources(events: CalendarEventDTO[], selectedSourceIds: string[] | null) {
  return selectedSourceIds === null ? events : events.filter((event) => event.sourceId && selectedSourceIds.includes(event.sourceId));
}

function shiftMonth(value: string, direction: -1 | 1) {
  const [year, month] = value.split('-').map(Number);
  const next = new Date(year!, month! - 1 + direction, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

function MiniCalendar({ events, selectedDate, onSelectDate }: { events: CalendarEventDTO[]; selectedDate: string; onSelectDate: (date: string) => void }) {
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  useEffect(() => setMonth(selectedDate.slice(0, 7)), [selectedDate]);
  const dates = useMemo(() => calendarMonthDates(`${month}-01`), [month]);
  const eventDates = useMemo(() => new Set(groupCalendarEventsByDate(events).map((group) => group.date)), [events]);
  const today = calendarDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const weekdays = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
  return <div role="group" aria-label="Minicalendário" className="p-3">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-slate-900">{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`))}</h3>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Mês anterior no minicalendário" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" aria-label="Próximo mês no minicalendário" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
    <div className="grid grid-cols-7 gap-y-1 text-center">
      {weekdays.map((day) => <span key={day} className="py-1 text-[10px] font-semibold text-slate-400">{day}</span>)}
      {dates.map((date) => <button key={date} type="button" aria-label={`Ir para ${new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))}`} aria-current={date === today ? 'date' : undefined} aria-pressed={date === selectedDate} onClick={() => onSelectDate(date)} className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${date === selectedDate ? 'bg-emerald-700 font-semibold text-white' : date === today ? 'font-semibold text-emerald-800 ring-1 ring-emerald-600' : date.startsWith(month) ? 'text-slate-700 hover:bg-emerald-50' : 'text-slate-300 hover:bg-slate-50'}`}>
        {Number(date.slice(-2))}{eventDates.has(date) && <span aria-hidden="true" className={`absolute bottom-0.5 h-1 w-1 rounded-full ${date === selectedDate ? 'bg-white' : 'bg-emerald-600'}`} />}
      </button>)}
    </div>
  </div>;
}

export function CalendarMemberAgenda({
  events, isLoading, error, retryableError, period, rangeFrom, selectedDate, viewMode: controlledViewMode, onViewModeChange, customFrom, customTo, hasConnection, own, rangeLabel, navigationDisabled, todayDisabled,
  onPeriodChange, onCustomFromChange, onCustomToChange, onPrevious, onNext, onToday, onDateSelect, onRetry,
}: {
  events: CalendarEventDTO[];
  isLoading: boolean;
  error: string | null;
  retryableError: boolean;
  period: CalendarPeriod;
  rangeFrom: string;
  selectedDate: string;
  viewMode?: CalendarViewMode;
  onViewModeChange?: (mode: CalendarViewMode) => void;
  customFrom: string;
  customTo: string;
  hasConnection: boolean;
  own: boolean;
  rangeLabel: string;
  navigationDisabled: boolean;
  todayDisabled: boolean;
  onPeriodChange: (value: CalendarPeriod) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onDateSelect: (date: string) => void;
  onRetry: () => void;
}) {
  const [localViewMode, setLocalViewMode] = useState<CalendarViewMode>('calendar');
  const viewMode = controlledViewMode ?? localViewMode;
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[] | null>(null);
  const [knownSources, setKnownSources] = useState<Map<string, { id: string; name: string; color: string | null }>>(() => new Map());
  const [pendingDaySelection, setPendingDaySelection] = useState<{ date: string; id: number; sameMonth: boolean; previousRangeFrom: string } | null>(null);
  const [daySelectionRequest, setDaySelectionRequest] = useState<{ date: string; id: number } | null>(null);
  const selectionId = useRef(0);
  const setView = (mode: CalendarViewMode) => {
    if (mode !== 'calendar') {
      setPendingDaySelection(null);
      setDaySelectionRequest(null);
    }
    onViewModeChange?.(mode);
    setLocalViewMode(mode);
    if (mode === 'calendar' && period !== 'month') onPeriodChange('month');
  };
  const cancelPendingDaySelection = useCallback((action: () => void) => {
    setPendingDaySelection(null);
    setDaySelectionRequest(null);
    action();
  }, []);
  const acknowledgeDaySelectionRequest = useCallback((id: number) => {
    setDaySelectionRequest((current) => current?.id === id ? null : current);
  }, []);
  const periods: Array<{ value: CalendarPeriod; label: string }> = [
    { value: 'week', label: 'Semana' }, { value: '15days', label: '15 dias' }, { value: 'month', label: 'Mês' }, { value: 'custom', label: 'Personalizado' },
  ];
  const sources = useMemo(() => [...new Map([...knownSources, ...events.filter((event) => event.sourceId).map((event) => [event.sourceId!, {
    id: event.sourceId!, name: event.sourceName?.trim() || 'Agenda identificada', color: safeCalendarSourceColor(event.sourceColor),
  }] as const)]).values()], [events, knownSources]);
  useEffect(() => {
    if (!events.length) return;
    setKnownSources((current) => {
      const next = new Map(current);
      for (const event of events) if (event.sourceId) next.set(event.sourceId, { id: event.sourceId, name: event.sourceName?.trim() || 'Agenda identificada', color: safeCalendarSourceColor(event.sourceColor) });
      return next.size === current.size && [...next].every(([id, value]) => current.get(id)?.name === value.name && current.get(id)?.color === value.color) ? current : next;
    });
  }, [events]);
  useEffect(() => {
    if (!pendingDaySelection) return;
    if (error) { setPendingDaySelection(null); return; }
    if (selectedDate === pendingDaySelection.date && !isLoading && (pendingDaySelection.sameMonth || rangeFrom !== pendingDaySelection.previousRangeFrom)) {
      setDaySelectionRequest({ date: pendingDaySelection.date, id: pendingDaySelection.id });
      setPendingDaySelection(null);
    }
  }, [error, isLoading, pendingDaySelection, rangeFrom, selectedDate]);
  if (!hasConnection) return <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] text-slate-600">
    <span>{own ? 'Conecte sua conta para compartilhar compromissos com a organização.' : 'Este colaborador ainda não conectou um calendário.'}</span>
  </div>;

  const groups = groupCalendarEventsByDate(events);
  const calendarView = viewMode === 'calendar';
  const filteredEvents = filterCalendarEventsBySources(events, selectedSourceIds);
  const toggleSource = (id: string, checked: boolean) => setSelectedSourceIds((current) => {
    const selected = current === null ? sources.map((source) => source.id) : current;
    const next = checked ? [...new Set([...selected, id])] : selected.filter((value) => value !== id);
    return next.length === sources.length ? null : next;
  });
  const selectMiniCalendarDate = (date: string) => {
    const id = ++selectionId.current;
    setPendingDaySelection({ date, id, sameMonth: date.slice(0, 7) === selectedDate.slice(0, 7), previousRangeFrom: rangeFrom });
    onDateSelect(date);
  };
  return (
    <div className="py-3 sm:py-4">
      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_4px_rgba(15,23,42,0.05)] sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2"><CalendarDays className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" /><span className="block truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">CERUTI · CALENDÁRIO</span></div>
          <div className="flex items-center gap-1.5">
            <div role="group" aria-label="Visualização da agenda" className="inline-flex items-center gap-0.5 rounded-lg border border-emerald-200 bg-emerald-50/70 p-1">
              <button type="button" aria-pressed={viewMode === 'list'} onClick={() => setView('list')} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors ${viewMode === 'list' ? 'bg-white text-emerald-900 shadow-sm ring-1 ring-emerald-200' : 'text-slate-600 hover:bg-white/70'}`}><List className="h-4 w-4" aria-hidden="true" />Lista</button>
              <button type="button" aria-pressed={viewMode === 'calendar'} onClick={() => setView('calendar')} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors ${viewMode === 'calendar' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-white/70'}`}><CalendarDays className="h-4 w-4" aria-hidden="true" />Calendário</button>
            </div>
            {calendarView && <button type="button" aria-expanded={sidebarOpen} aria-controls="calendar-navigation-sidebar" onClick={() => setSidebarOpen((value) => !value)} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><span className="hidden sm:inline">{sidebarOpen ? 'Recolher painel' : 'Mostrar painel'}</span>{sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}</button>}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <CalendarPeriodNavigation label={rangeLabel} onPrevious={() => cancelPendingDaySelection(onPrevious)} onNext={() => cancelPendingDaySelection(onNext)} onToday={() => cancelPendingDaySelection(onToday)} disabled={navigationDisabled} todayDisabled={todayDisabled} />
            {viewMode === 'list' && <div role="group" aria-label="Período da agenda" className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/70 p-1">
              {periods.map((item) => <button key={item.value} type="button" aria-pressed={period === item.value} onClick={() => onPeriodChange(item.value)} className={`min-h-8 shrink-0 rounded-md px-2.5 text-[13px] font-medium transition-colors motion-reduce:transition-none ${period === item.value ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/80 hover:text-slate-800'}`}>{item.label}</button>)}
            </div>}
          </div>
          <p className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium tabular-nums text-slate-600">{isLoading ? 'Atualizando agenda…' : `${filteredEvents.length} compromisso${filteredEvents.length === 1 ? '' : 's'}`}</p>
        </div>
      </div>
      {viewMode === 'list' && period === 'custom' && <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="text-xs text-slate-500">De <input aria-label="Data inicial" type="date" value={customFrom} onChange={(event) => onCustomFromChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
        <label className="text-xs text-slate-500">Até <input aria-label="Data final" type="date" value={customTo} onChange={(event) => onCustomToChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
      </div>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm text-red-700"><CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{error}{retryableError && <button type="button" onClick={onRetry} className="ml-auto min-h-8 rounded px-2 text-xs font-semibold hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">Tentar novamente</button>}</div>}
      {isLoading && viewMode === 'list' && <div role="status" aria-label="Carregando compromissos" className="space-y-2"><div className="h-9 animate-pulse rounded bg-slate-200/70" /><div className="h-9 animate-pulse rounded bg-slate-200/70" /></div>}
      {!isLoading && !error && viewMode === 'list' && events.length === 0 && <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-4 py-10 text-center"><p className="text-sm font-semibold text-slate-700">Nenhum compromisso neste período</p><p className="mt-1 text-xs text-slate-500">Tente outra data ou selecione um intervalo diferente.</p></div>}
      {!error && viewMode === 'calendar' && <div className="flex min-w-0 flex-col gap-3 pb-16 md:flex-row md:items-start">
        {sidebarOpen && <div className="w-full shrink-0 md:sticky md:top-3 md:w-60">
          <aside id="calendar-navigation-sidebar" aria-label="Navegação e filtros do calendário" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <MiniCalendar events={events} selectedDate={selectedDate} onSelectDate={selectMiniCalendarDate} />
          <div className="border-t border-slate-100 p-3">
            <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Agendas</h3><div className="flex gap-2"><button type="button" onClick={() => setSelectedSourceIds(null)} className="text-[11px] font-medium text-emerald-800 hover:underline">Todas</button><button type="button" onClick={() => setSelectedSourceIds([])} className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline">Nenhuma</button></div></div>
            {sources.length === 0 ? <p className="text-xs leading-5 text-slate-500">A origem dos compromissos aparecerá aqui quando estiver disponível.</p> : <fieldset className="space-y-1.5"><legend className="sr-only">Filtrar compromissos por agenda</legend>
              {sources.map((source) => <label key={source.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs text-slate-700 hover:bg-slate-50"><input type="checkbox" checked={selectedSourceIds === null || selectedSourceIds.includes(source.id)} onChange={(event) => toggleSource(source.id, event.currentTarget.checked)} className="h-4 w-4 rounded border-slate-300 text-emerald-700 accent-emerald-700 focus:ring-emerald-600" /><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400" style={source.color ? { backgroundColor: source.color } : undefined} /><span className="min-w-0 truncate">{source.name}</span></label>)}
            </fieldset>}
          </div>
          </aside>
          <section aria-label="Legenda de cores do calendário" className="mt-2 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Legenda de cores</h3>
            {sources.length === 0 ? <p className="text-xs leading-5 text-slate-500">As cores das agendas aparecerão aqui quando houver compromissos com origem identificada.</p> : <ul className="space-y-1.5">
              {sources.map((source) => <li key={source.id} className="flex min-h-7 items-center gap-2 text-xs text-slate-700"><span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-sm border border-slate-200 border-l-[3px] bg-slate-100" style={{ borderLeftColor: source.color || '#94a3b8', backgroundColor: source.color ? `color-mix(in srgb, ${source.color} 12%, white)` : '#f1f5f9' }} /><span className="min-w-0 truncate">{source.name}{source.color ? '' : ' · cor padrão'}</span></li>)}
            </ul>}
          </section>
        </div>}
        <div className="min-w-0 flex-1">{isLoading ? <div role="status" aria-label="Carregando calendário" className="space-y-2 rounded-xl border border-slate-200 bg-white p-4"><div className="h-8 animate-pulse rounded bg-slate-100"/><div className="h-64 animate-pulse rounded bg-slate-100"/></div> : <CalendarGridView events={filteredEvents} period="month" from={rangeFrom} selectedDate={selectedDate} daySelectionRequest={daySelectionRequest} onDaySelectionRequestHandled={acknowledgeDaySelectionRequest} onDateSelect={selectMiniCalendarDate} />}</div>
      </div>}
      {!isLoading && !error && viewMode === 'list' && events.length > 0 && <div className="space-y-3 pb-16">{groups.map((group) => <CalendarEventGroup key={group.date} date={group.date} events={group.events} />)}</div>}
    </div>
  );
}
