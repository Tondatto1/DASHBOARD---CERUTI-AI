import { ChevronDown, ChevronUp, CircleAlert, Clock3, LoaderCircle } from 'lucide-react';
import type { TeamMember } from '../../dashboard/team';
import type { CalendarConnectionDTO, CalendarEventDTO, CalendarSyncTrackingPhase } from '../../calendar/api';
import type { CalendarPeriod } from '../../calendar/ranges';
import { formatPhoneE164 } from '../../dashboard/phone-format';
import { CalendarConnectionActions } from './CalendarConnectionActions';
import { CalendarMemberAgenda } from './CalendarMemberAgenda';

function initials(value: string) {
  return value.trim().split(/\s+/u).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('pt-BR') || '?';
}

const colors = ['bg-sky-100 text-sky-800', 'bg-violet-100 text-violet-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-teal-100 text-teal-800'];
const syncLabels: Record<CalendarConnectionDTO['syncStatus'], string> = {
  IDLE: 'Aguardando primeira sincronização', QUEUED: 'Na fila', SYNCING: 'Sincronizando', SUCCEEDED: 'Sincronizado', FAILED: 'Falha na sincronização', REAUTH_REQUIRED: 'Reconexão necessária',
};

function syncedAt(value: string | null) {
  if (!value) return 'Sem sincronização concluída';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sem sincronização concluída';
  const today = new Date();
  const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  const formatted = new Intl.DateTimeFormat('pt-BR', sameDay ? { timeStyle: 'short' } : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  return `Sincronizado ${sameDay ? 'às ' : 'em '}${formatted}`;
}

export function CalendarMemberRow({
  member, index, connection, currentMembershipId, expanded, events, eventLoading, eventError, period, customFrom, customTo,
  busy, syncBlocked, confirmingDisconnect, trackingPhase, onToggleAgenda, onConnect, onSync, onCheckSyncStatus, onAskDisconnect, onDisconnect, onCancelDisconnect,
  rangeLabel, navigationDisabled, todayDisabled, onPrevious, onNext, onToday, onPeriodChange, onCustomFromChange, onCustomToChange, onRetryEvents,
  retryableError,
}: {
  member: TeamMember;
  index: number;
  connection: CalendarConnectionDTO | null;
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
  confirmingDisconnect: boolean;
  trackingPhase: CalendarSyncTrackingPhase | null;
  rangeLabel: string;
  navigationDisabled: boolean;
  todayDisabled: boolean;
  retryableError: boolean;
  onToggleAgenda: () => void;
  onConnect: (provider: 'google' | 'microsoft') => void;
  onSync: () => void;
  onCheckSyncStatus: () => void;
  onAskDisconnect: () => void;
  onDisconnect: () => void;
  onCancelDisconnect: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  onPeriodChange: (period: CalendarPeriod) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onRetryEvents: () => void;
}) {
  const own = member.membershipId === currentMembershipId;
  const connected = connection?.status === 'CONNECTED';
  const agendaPanelId = `calendar-agenda-${encodeURIComponent(member.membershipId)}`;
  const trackingUnconfirmed = own && (trackingPhase === 'TIMED_OUT' || trackingPhase === 'ERROR');
  const busyPolling = own && (trackingPhase === 'REQUESTED' || trackingPhase === 'QUEUED' || trackingPhase === 'SYNCING');
  const currentSyncStatus = trackingUnconfirmed ? null : connection?.syncStatus ?? null;
  const phone = formatPhoneE164(member.phone.activePhoneE164 ?? member.phone.display);

  return (
    <article className="min-w-0">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-2.5 transition-colors hover:bg-slate-50/60 motion-reduce:transition-none sm:px-4 sm:py-3 xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:gap-x-4">
        <button
          type="button"
          aria-label={`${expanded ? 'Recolher' : 'Expandir'} agenda de ${member.name}`}
          aria-expanded={expanded}
          aria-controls={agendaPanelId}
          onClick={onToggleAgenda}
          className="group grid min-h-10 min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 xl:grid-cols-[auto_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,.8fr)] xl:gap-x-5"
        >
          <span className={`${connection ? 'row-span-3' : 'row-span-2'} flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold xl:row-span-1 ${colors[index % colors.length]}`}>{initials(member.name)}</span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="min-w-0 max-w-full break-words text-[15px] font-semibold leading-5 text-slate-800">{member.name}</span>
              {own && <span className="text-xs text-slate-500">Você</span>}
            </span>
            <span className="mt-0.5 block text-[13px] leading-4 text-slate-600">
              {phone && <span>{phone}</span>}
            </span>
          </span>
          <span className="col-start-2 flex min-w-0 flex-col gap-0.5 break-words text-xs leading-4 text-slate-600 xl:col-start-3 xl:row-start-1">
            {connection ? <>
              <span className={`inline-flex min-w-0 items-baseline gap-1.5 font-medium ${connected ? 'text-slate-700' : 'text-amber-700'}`}>
                <span className={`h-1.5 w-1.5 shrink-0 self-center rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {connection.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'} · {connected ? 'Conectado' : 'Reconexão necessária'}
              </span>
            </> : <span className="inline-flex items-center gap-1.5 text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-slate-300" />Calendário não conectado</span>}
          </span>
          {connection && <span className="col-start-2 flex min-w-0 flex-col gap-0.5 break-words text-xs leading-4 text-slate-500 xl:col-start-4 xl:row-start-1">
              {trackingUnconfirmed && <span className="font-medium text-amber-700">{trackingPhase === 'TIMED_OUT' ? 'Sem confirmação do servidor' : 'Status indisponível'}</span>}
              {!trackingUnconfirmed && currentSyncStatus === 'FAILED' && <span className="inline-flex items-center gap-1 text-amber-700"><CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />{syncLabels.FAILED}</span>}
              {currentSyncStatus && (currentSyncStatus === 'QUEUED' || currentSyncStatus === 'SYNCING') && <span className="inline-flex items-center gap-1"><LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />{currentSyncStatus === 'SYNCING' ? 'Processando' : syncLabels[currentSyncStatus]}</span>}
              {busyPolling && trackingPhase === 'REQUESTED' && <span className="inline-flex items-center gap-1"><LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />Solicitado</span>}
              <span className="inline-flex min-w-0 items-center gap-1.5"><Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />{syncedAt(connection.lastSuccessfulSyncAt)}</span>
          </span>}
        </button>
        {own && <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 pl-12 xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-end xl:pl-0">
          <CalendarConnectionActions membershipId={member.membershipId} currentMembershipId={currentMembershipId} connection={connection} busy={busy} syncBlocked={syncBlocked} confirmingDisconnect={confirmingDisconnect} trackingPhase={trackingPhase} onConnect={onConnect} onSync={onSync} onCheckSyncStatus={onCheckSyncStatus} onAskDisconnect={onAskDisconnect} onDisconnect={onDisconnect} onCancelDisconnect={onCancelDisconnect} />
        </div>}
        <button type="button" aria-label={`${expanded ? 'Recolher' : 'Expandir'} agenda de ${member.name}`} aria-expanded={expanded} aria-controls={agendaPanelId} onClick={onToggleAgenda} className="col-start-2 row-start-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 xl:col-start-3">
          {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      <div id={agendaPanelId} hidden={!expanded} className="calendar-agenda-panel border-t border-slate-100 bg-slate-50/70 px-3 sm:px-4">
        {expanded && connection?.accountEmail && <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 border-b border-slate-200/70 py-2.5 text-xs text-slate-500"><span>Conta conectada</span><span className="min-w-0 break-all font-medium text-slate-700">{connection.accountEmail}</span></div>}
        {expanded && <CalendarMemberAgenda events={events} isLoading={eventLoading} error={eventError} retryableError={retryableError} period={period} customFrom={customFrom} customTo={customTo} hasConnection={Boolean(connection)} own={own} rangeLabel={rangeLabel} navigationDisabled={navigationDisabled} todayDisabled={todayDisabled} onPeriodChange={onPeriodChange} onCustomFromChange={onCustomFromChange} onCustomToChange={onCustomToChange} onPrevious={onPrevious} onNext={onNext} onToday={onToday} onRetry={onRetryEvents} />}
      </div>
    </article>
  );
}
