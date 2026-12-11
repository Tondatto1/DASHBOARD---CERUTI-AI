import { useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { groupCalendarEventsByDate } from '../../calendar/events-presentation';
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

export function CalendarMemberAgenda({
  events, isLoading, error, retryableError, period, rangeFrom, customFrom, customTo, hasConnection, own, rangeLabel, navigationDisabled, todayDisabled,
  onPeriodChange, onCustomFromChange, onCustomToChange, onPrevious, onNext, onToday, onRetry,
}: {
  events: CalendarEventDTO[];
  isLoading: boolean;
  error: string | null;
  retryableError: boolean;
  period: CalendarPeriod;
  rangeFrom: string;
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
  onRetry: () => void;
}) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(readCalendarViewMode);
  const setView = (mode: CalendarViewMode) => {
    setViewMode(mode);
    try { window.localStorage.setItem(CALENDAR_VIEW_MODE_KEY, mode); }
    catch { /* The selection still applies for this page when storage is unavailable. */ }
  };
  const periods: Array<{ value: CalendarPeriod; label: string }> = [
    { value: 'week', label: 'Semana' }, { value: '15days', label: '15 dias' }, { value: 'month', label: 'Mês' }, { value: 'custom', label: 'Personalizado' },
  ];
  if (!hasConnection) return <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] text-slate-600">
    <span>{own ? 'Conecte sua conta para compartilhar compromissos com a organização.' : 'Este colaborador ainda não conectou um calendário.'}</span>
  </div>;

  const groups = groupCalendarEventsByDate(events);
  return (
    <div className="py-3 sm:py-4">
      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <CalendarPeriodNavigation label={rangeLabel} onPrevious={onPrevious} onNext={onNext} onToday={onToday} disabled={navigationDisabled} todayDisabled={todayDisabled} />
          <div role="group" aria-label="Período da agenda" className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-slate-200 bg-white p-0.5">
            {periods.map((item) => <button key={item.value} type="button" aria-pressed={period === item.value} onClick={() => onPeriodChange(item.value)} className={`min-h-8 shrink-0 rounded px-2 text-[13px] font-medium transition-colors motion-reduce:transition-none ${period === item.value ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'}`}>{item.label}</button>)}
          </div>
          <div role="group" aria-label="Visualização da agenda" className="inline-flex w-fit items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5">
            <button type="button" aria-pressed={viewMode === 'list'} onClick={() => setView('list')} className={`min-h-8 rounded px-3 text-[13px] font-medium ${viewMode === 'list' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50'}`}>Lista</button>
            <button type="button" aria-pressed={viewMode === 'calendar'} onClick={() => setView('calendar')} className={`min-h-8 rounded px-3 text-[13px] font-medium ${viewMode === 'calendar' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-50'}`}>Calendário</button>
          </div>
        </div>
        <p className="text-xs tabular-nums text-slate-600">{isLoading ? 'Atualizando agenda…' : `${events.length} compromisso${events.length === 1 ? '' : 's'}`}</p>
      </div>
      {period === 'custom' && <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="text-xs text-slate-500">De <input aria-label="Data inicial" type="date" value={customFrom} onChange={(event) => onCustomFromChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
        <label className="text-xs text-slate-500">Até <input aria-label="Data final" type="date" value={customTo} onChange={(event) => onCustomToChange(event.target.value)} className="ml-1 min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600" /></label>
      </div>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm text-red-700"><CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{error}{retryableError && <button type="button" onClick={onRetry} className="ml-auto min-h-8 rounded px-2 text-xs font-semibold hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">Tentar novamente</button>}</div>}
      {isLoading && <div role="status" aria-label="Carregando compromissos" className="space-y-2"><div className="h-9 animate-pulse rounded bg-slate-200/70" /><div className="h-9 animate-pulse rounded bg-slate-200/70" /></div>}
      {!isLoading && !error && events.length === 0 && <div className="rounded-md border border-dashed border-slate-200 bg-white/60 px-4 py-6 text-center"><p className="text-sm font-medium text-slate-700">Nenhum compromisso neste período</p><p className="mt-1 text-xs text-slate-500">Tente outra data ou selecione um intervalo diferente.</p></div>}
      {!isLoading && !error && events.length > 0 && (viewMode === 'calendar'
        ? period === 'week' || period === 'month'
          ? <CalendarGridView events={events} period={period} from={rangeFrom} />
          : <div role="status" className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-center text-sm text-slate-600">A visualização Calendário está disponível nos períodos Semana e Mês. Selecione um deles para continuar.</div>
        : <div className="space-y-3">{groups.map((group) => <CalendarEventGroup key={group.date} date={group.date} events={group.events} />)}</div>)}
    </div>
  );
}
