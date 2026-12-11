import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { groupCalendarEventsByDate } from '../../calendar/events-presentation';
import { calendarDateKey, calendarMonthDates, safeCalendarSourceColor } from '../../calendar/grid';
import type { CalendarEventDTO } from '../../calendar/types';
import type { CalendarPeriod } from '../../calendar/ranges';
import { CalendarEventGroup } from './CalendarEventGroup';
import { CalendarGridView } from './CalendarGridView';
import { CalendarPeriodNavigation } from './CalendarPeriodNavigation';

type CalendarViewMode = 'list' | 'calendar';
const CALENDAR_VIEW_MODE_KEY = 'ceruti-calendar-view-mode';

function readCalendarViewMode(): CalendarViewMode {
  try { return window.localStorage.getItem(CALENDAR_VIEW_MODE_KEY) === 'calendar' ? 'calendar' : 'list'; }
  catch { return 'list'; }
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
      <h3 className="text-sm font-semibold capitalize text-slate-900">{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`))}</h3>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Mês anterior no minicalendário" onClick={() => setMonth((value) => shiftMonth(value, -1))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
        <button type="button" aria-label="Próximo mês no minicalendário" onClick={() => setMonth((value) => shiftMonth(value, 1))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
    <div className="grid grid-cols-7 gap-y-1 text-center">
      {weekdays.map((day) => <span key={day} className="py-1 text-[10px] font-semibold text-slate-400">{day}</span>)}
      {dates.map((date) => <button key={date} type="button" aria-label={`Ir para ${new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))}`} aria-current={date === selectedDate ? 'date' : undefined} onClick={() => onSelectDate(date)} className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs tabular-nums transition-colors ${date === selectedDate ? 'bg-emerald-700 font-semibold text-white' : date === today ? 'font-semibold text-emerald-800 ring-1 ring-emerald-600' : date.startsWith(month) ? 'text-slate-700 hover:bg-emerald-50' : 'text-slate-300 hover:bg-slate-50'}`}>
        {Number(date.slice(-2))}{eventDates.has(date) && <span aria-hidden="true" className={`absolute bottom-0.5 h-1 w-1 rounded-full ${date === selectedDate ? 'bg-white' : 'bg-emerald-600'}`} />}
      </button>)}
    </div>
  </div>;
}

export function CalendarMemberAgenda({
  events, isLoading, error, retryableError, period, rangeFrom, selectedDate, customFrom, customTo, hasConnection, own, rangeLabel, navigationDisabled, todayDisabled,
  onPeriodChange, onCustomFromChange, onCustomToChange, onPrevious, onNext, onToday, onDateSelect, onRetry,
}: {
  events: CalendarEventDTO[];
  isLoading: boolean;
  error: string | null;
  retryableError: boolean;
  period: CalendarPeriod;
  rangeFrom: string;
  selectedDate: string;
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
  const [viewMode, setViewMode] = useState<CalendarViewMode>(readCalendarViewMode);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth >= 1024);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const setView = (mode: CalendarViewMode) => {
    setViewMode(mode);
    try { window.localStorage.setItem(CALENDAR_VIEW_MODE_KEY, mode); }
    catch { /* The selection still applies for this page when storage is unavailable. */ }
  };
  const periods: Array<{ value: CalendarPeriod; label: string }> = [
    { value: 'week', label: 'Semana' }, { value: '15days', label: '15 dias' }, { value: 'month', label: 'Mês' }, { value: 'custom', label: 'Personalizado' },
  ];
  const sources = useMemo(() => [...new Map(events.filter((event) => event.sourceId).map((event) => [event.sourceId!, {
    id: event.sourceId!, name: event.sourceName?.trim() || 'Agenda identificada', color: safeCalendarSourceColor(event.sourceColor),
  }])).values()], [events]);
  if (!hasConnection) return <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] text-slate-600">
    <span>{own ? 'Conecte sua conta para compartilhar compromissos com a organização.' : 'Este colaborador ainda não conectou um calendário.'}</span>
  </div>;

  const groups = groupCalendarEventsByDate(events);
  const calendarView = viewMode === 'calendar' && (period === 'week' || period === 'month');
  const filteredEvents = selectedSourceIds.length > 0 ? events.filter((event) => event.sourceId && selectedSourceIds.includes(event.sourceId)) : events;
  const toggleSource = (id: string, checked: boolean) => setSelectedSourceIds((current) => {
    const selected = current.length === 0 ? sources.map((source) => source.id) : current;
    const next = checked ? [...new Set([...selected, id])] : selected.filter((value) => value !== id);
    return next.length === sources.length ? [] : next;
  });
  return (
    <div className="py-3 sm:py-4">
      <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_4px_rgba(15,23,42,0.05)] sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarDays className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">CERUTI · CALENDÁRIO</span><span className="block truncate text-base font-semibold text-slate-950 sm:text-lg">Agenda</span></div>
          </div>
          {calendarView && <button type="button" aria-expanded={sidebarOpen} aria-controls="calendar-navigation-sidebar" onClick={() => setSidebarOpen((value) => !value)} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><span className="hidden sm:inline">{sidebarOpen ? 'Recolher painel' : 'Mostrar painel'}</span>{sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}</button>}
        </div>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <CalendarPeriodNavigation label={rangeLabel} onPrevious={onPrevious} onNext={onNext} onToday={onToday} disabled={navigationDisabled} todayDisabled={todayDisabled} />
            <div role="group" aria-label="Período da agenda" className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/70 p-1">
            {periods.map((item) => <button key={item.value} type="button" aria-pressed={period === item.value} onClick={() => onPeriodChange(item.value)} className={`min-h-8 shrink-0 rounded-md px-2.5 text-[13px] font-medium transition-colors motion-reduce:transition-none ${period === item.value ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/80 hover:text-slate-800'}`}>{item.label}</button>)}
          </div>
            <div role="group" aria-label="Visualização da agenda" className="inline-flex w-fit items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/70 p-1">
            <button type="button" aria-pressed={viewMode === 'list'} onClick={() => setView('list')} className={`min-h-8 rounded-md px-3 text-[13px] font-medium transition-colors ${viewMode === 'list' ? 'bg-white text-slate-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/80'}`}>Lista</button>
            <button type="button" aria-pressed={viewMode === 'calendar'} onClick={() => setView('calendar')} className={`min-h-8 rounded-md px-3 text-[13px] font-medium transition-colors ${viewMode === 'calendar' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-white/80'}`}>Calendário</button>
          </div>
          </div>
          <div className="flex items-center justify-between gap-3 xl:justify-end"><p className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium tabular-nums text-slate-600">{isLoading ? 'Atualizando agenda…' : `${filteredEvents.length} compromisso${filteredEvents.length === 1 ? '' : 's'}`}</p></div>
        </div>
      </div>
      {period === 'custom' && <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="text-xs text-slate-500">De <input aria-label="Data inicial" type="date" value={customFrom} onChange={(event) => onCustomFromChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
        <label className="text-xs text-slate-500">Até <input aria-label="Data final" type="date" value={customTo} onChange={(event) => onCustomToChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
      </div>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm text-red-700"><CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{error}{retryableError && <button type="button" onClick={onRetry} className="ml-auto min-h-8 rounded px-2 text-xs font-semibold hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">Tentar novamente</button>}</div>}
      {isLoading && <div role="status" aria-label="Carregando compromissos" className="space-y-2"><div className="h-9 animate-pulse rounded bg-slate-200/70" /><div className="h-9 animate-pulse rounded bg-slate-200/70" /></div>}
      {!isLoading && !error && events.length === 0 && <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-4 py-10 text-center"><p className="text-sm font-semibold text-slate-700">Nenhum compromisso neste período</p><p className="mt-1 text-xs text-slate-500">Tente outra data ou selecione um intervalo diferente.</p></div>}
      {!isLoading && !error && events.length > 0 && (viewMode === 'calendar'
        ? period === 'week' || period === 'month'
          ? <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-start">
            {sidebarOpen && <aside id="calendar-navigation-sidebar" aria-label="Navegação e filtros do calendário" className="w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] md:sticky md:top-3 md:w-60">
              <MiniCalendar events={events} selectedDate={selectedDate} onSelectDate={onDateSelect} />
              <div className="border-t border-slate-100 p-3">
                <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Agendas</h3>{selectedSourceIds.length > 0 && <button type="button" onClick={() => setSelectedSourceIds([])} className="text-[11px] font-medium text-emerald-800 hover:underline">Limpar</button>}</div>
                {sources.length === 0 ? <p className="text-xs leading-5 text-slate-500">A origem dos compromissos aparecerá aqui quando estiver disponível.</p> : <fieldset className="space-y-1.5"><legend className="sr-only">Filtrar compromissos por agenda</legend>
                  {sources.map((source) => <label key={source.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs text-slate-700 hover:bg-slate-50"><input type="checkbox" checked={selectedSourceIds.length === 0 || selectedSourceIds.includes(source.id)} onChange={(event) => toggleSource(source.id, event.currentTarget.checked)} className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600" /><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400" style={source.color ? { backgroundColor: source.color } : undefined} /><span className="min-w-0 truncate">{source.name}</span></label>)}
                </fieldset>}
              </div>
            </aside>}
            <div className="min-w-0 flex-1"><CalendarGridView events={filteredEvents} period={period} from={rangeFrom} /></div>
          </div>
          : <div role="status" className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-center text-sm text-slate-600">A visualização Calendário está disponível nos períodos Semana e Mês. Selecione um deles para continuar.</div>
        : <div className="space-y-3">{groups.map((group) => <CalendarEventGroup key={group.date} date={group.date} events={group.events} />)}</div>)}
    </div>
  );
}
