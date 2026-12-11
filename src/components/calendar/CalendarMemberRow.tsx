import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { TeamMember } from '../../dashboard/team';
import type { CalendarConnectionDTO, CalendarEventDTO, CalendarSyncTrackingPhase } from '../../calendar/api';
import type { CalendarPeriod } from '../../calendar/ranges';
import { formatPhoneE164 } from '../../dashboard/phone-format';
import { formatFullName, formatShortName, getInitials } from '../../dashboard/user-name';
import { CalendarConnectionActions } from './CalendarConnectionActions';
import { CalendarConnectionSummary } from './CalendarConnectionSummary';
import { CalendarMemberAgenda } from './CalendarMemberAgenda';

const colors = ['bg-sky-100 text-sky-800', 'bg-violet-100 text-violet-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-teal-100 text-teal-800'];
export function CalendarMemberRow({
  member, peerNames = [], index, connection, connections, currentMembershipId, expanded, events, eventLoading, eventError, period, customFrom, customTo,
  busy, syncBlocked, trackingPhase, onToggleAgenda, onConnect, onSync, onCheckSyncStatus, onAskDisconnect, onManageCalendars, selectedCalendarCount,
  rangeLabel, rangeFrom, selectedDate, calendarViewMode, onCalendarViewModeChange, navigationDisabled, todayDisabled, onPrevious, onNext, onToday, onDateSelect, onPeriodChange, onCustomFromChange, onCustomToChange, onRetryEvents,
  retryableError,
}: {
  member: TeamMember;
  peerNames?: readonly string[];
  index: number;
  connection: CalendarConnectionDTO | null;
  connections?: CalendarConnectionDTO[];
  currentMembershipId: string;
  expanded: boolean;
  events: CalendarEventDTO[];
  eventLoading: boolean;
  eventError: string | null;
  period: CalendarPeriod;
  customFrom: string;
  customTo: string;
  busy: boolean;
  syncBlocked: boolean;
  /** Accepted for callers on the previous interface; sync feedback is now shown in the floating toast. */
  syncCountdown?: string | null;
  syncStatusMessage?: string | null;
  trackingPhase: CalendarSyncTrackingPhase | null;
  rangeLabel: string;
  rangeFrom?: string;
  selectedDate: string;
  calendarViewMode: 'list' | 'calendar';
  onCalendarViewModeChange: (mode: 'list' | 'calendar') => void;
  navigationDisabled: boolean;
  todayDisabled: boolean;
  retryableError: boolean;
  onToggleAgenda: () => void;
  onConnect: (provider: 'google' | 'microsoft') => void;
  onSync: () => void;
  onCheckSyncStatus: () => void;
  onAskDisconnect: (connection: CalendarConnectionDTO) => void;
  onManageCalendars?: () => void;
  selectedCalendarCount?: number | null;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onDateSelect: (date: string) => void;
  onPeriodChange: (period: CalendarPeriod) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onRetryEvents: () => void;
}) {
  const own = member.membershipId === currentMembershipId;
  const fullName = formatFullName(member.name);
  const shortName = formatShortName(member.name, peerNames);
  const agendaPanelId = `calendar-agenda-${encodeURIComponent(member.membershipId)}`;
  const [agendaPanelMounted, setAgendaPanelMounted] = useState(expanded);
  const [agendaPanelClosing, setAgendaPanelClosing] = useState(false);
  const agendaPanelWasMounted = useRef(expanded);
  useEffect(() => {
    if (expanded) {
      agendaPanelWasMounted.current = true;
      setAgendaPanelMounted(true);
      setAgendaPanelClosing(false);
      return;
    }
    if (!agendaPanelWasMounted.current) return;
    setAgendaPanelClosing(true);
    const closeDelay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
    const timeout = window.setTimeout(() => {
      agendaPanelWasMounted.current = false;
      setAgendaPanelMounted(false);
      setAgendaPanelClosing(false);
    }, closeDelay);
    return () => window.clearTimeout(timeout);
  }, [expanded]);
  const busyPolling = own && (trackingPhase === 'REQUESTING' || trackingPhase === 'REQUESTED' || trackingPhase === 'QUEUED' || trackingPhase === 'SYNCING' || trackingPhase === 'REFRESHING'
    || (trackingPhase === null && (connection?.syncStatus === 'QUEUED' || connection?.syncStatus === 'SYNCING')));
  const phone = formatPhoneE164(member.phone?.activePhoneE164 ?? member.phone?.display ?? null);
  const memberConnections = connections ?? (connection ? [connection] : []);

  return (
    <article className="min-w-0" style={{ contentVisibility: 'auto', containIntrinsicSize: expanded ? 'auto 32rem' : 'auto 7rem' }}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-3 py-4 transition-colors hover:bg-slate-50/70 motion-reduce:transition-none sm:px-4 sm:py-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-4">
        <button
          type="button"
          aria-label={`${expanded ? 'Recolher' : 'Expandir'} agenda de ${fullName}`}
          aria-expanded={expanded}
          aria-controls={agendaPanelId}
          onClick={onToggleAgenda}
          className="group col-start-1 row-start-1 flex min-h-10 min-w-0 flex-wrap items-center gap-x-5 gap-y-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${colors[index % colors.length]}`}>{getInitials(member.name)}</span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span title={fullName} aria-label={fullName} className="min-w-0 max-w-full break-words text-[15px] font-semibold leading-5 text-slate-900">{shortName}</span>
                {own && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium leading-4 text-slate-600">Você</span>}
              </span>
              <span className="mt-1 block break-words text-[13px] leading-4 text-slate-600">{phone}</span>
            </span>
          </span>
          <CalendarConnectionSummary connections={memberConnections} own={own} updatingProvider={busyPolling ? connection?.provider ?? null : null} />
        </button>
        {own && <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2 pl-12 xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-end xl:pl-0">
          <CalendarConnectionActions membershipId={member.membershipId} currentMembershipId={currentMembershipId} connection={connection} busy={busy} syncBlocked={syncBlocked} trackingPhase={trackingPhase} onConnect={onConnect} onSync={onSync} onCheckSyncStatus={onCheckSyncStatus} onAskDisconnect={onAskDisconnect} onManageCalendars={onManageCalendars} selectedCalendarCount={selectedCalendarCount} />
        </div>}
        <button type="button" aria-label={`${expanded ? 'Recolher' : 'Expandir'} agenda de ${fullName}`} aria-expanded={expanded} aria-controls={agendaPanelId} onClick={onToggleAgenda} className="col-start-2 row-start-1 inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 xl:col-start-3">
          {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      <div id={agendaPanelId} hidden={!agendaPanelMounted} aria-hidden={!expanded} inert={!expanded} data-closing={agendaPanelClosing || undefined} className="calendar-agenda-panel border-t border-slate-100 bg-slate-50/70">
        <div className="min-h-0 overflow-hidden px-3 sm:px-4">
        {agendaPanelMounted && memberConnections.some((item) => item.accountEmail) && <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-1 border-b border-slate-200/70 py-2.5 text-xs text-slate-500">
          <span>Contas conectadas</span>
          <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 font-medium text-slate-700">
            {memberConnections.filter((item) => item.accountEmail).map((item) => <span key={`${item.provider}:${item.connectedAt}`} className="min-w-0 break-all">
              <span className="text-slate-500">{item.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'}:</span> {item.accountEmail}
            </span>)}
          </span>
        </div>}
        {agendaPanelMounted && <CalendarMemberAgenda events={events} isLoading={eventLoading} error={eventError} retryableError={retryableError} period={period} rangeFrom={rangeFrom ?? customFrom} selectedDate={selectedDate} viewMode={calendarViewMode} onViewModeChange={onCalendarViewModeChange} customFrom={customFrom} customTo={customTo} hasConnection={memberConnections.length > 0} own={own} rangeLabel={rangeLabel} navigationDisabled={navigationDisabled} todayDisabled={todayDisabled} onPeriodChange={onPeriodChange} onCustomFromChange={onCustomFromChange} onCustomToChange={onCustomToChange} onPrevious={onPrevious} onNext={onNext} onToday={onToday} onDateSelect={onDateSelect} onRetry={onRetryEvents} />}
        </div>
      </div>
    </article>
  );
}
