import { CalendarDays, LoaderCircle, RefreshCw, Unplug } from 'lucide-react';
import { calendarMemberActions, type CalendarConnectionDTO, type CalendarProvider } from '../../calendar/api';
import { CalendarActionMenu } from './CalendarActionMenu';

export function CalendarConnectionActions({
  membershipId, currentMembershipId, connection, busy, syncBlocked, trackingPhase, onConnect, onSync, onCheckSyncStatus, onAskDisconnect,
}: {
  membershipId: string;
  currentMembershipId: string;
  connection: CalendarConnectionDTO | null;
  busy: boolean;
  syncBlocked: boolean;
  trackingPhase: import('../../calendar/api').CalendarSyncTrackingPhase | null;
  onConnect: (provider: CalendarProvider) => void;
  onSync: () => void;
  onCheckSyncStatus: () => void;
  onAskDisconnect: (connection: CalendarConnectionDTO) => void;
}) {
  const actions = calendarMemberActions(membershipId, currentMembershipId, connection);
  if (!actions.canConnect && !actions.canSync && !actions.canDisconnect && !actions.canReconnect) return null;
  if (actions.canConnect) return <CalendarActionMenu label="Conectar calendário" bordered disabled={busy} icon={busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />} items={[{
    label: 'Google Calendar',
    icon: <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />,
    onSelect: () => onConnect('google'),
  }]} />;
  const needsReauth = actions.canReconnect;
  const isTracking = trackingPhase === 'REQUESTING' || trackingPhase === 'REQUESTED' || trackingPhase === 'QUEUED' || trackingPhase === 'SYNCING' || trackingPhase === 'REFRESHING';
  const needsStatusCheck = trackingPhase === 'TIMED_OUT' || trackingPhase === 'ERROR';
  return <div className="flex flex-wrap items-center gap-2">
      {needsReauth ? <button type="button" disabled={busy} onClick={() => onConnect(connection.provider)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}Reconectar</button>
        : needsStatusCheck ? <button type="button" disabled={busy} onClick={onCheckSyncStatus} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"><RefreshCw className="h-3.5 w-3.5" />Consultar status</button>
          : actions.canSync && <button type="button" disabled={busy || isTracking || syncBlocked || connection.syncStatus === 'QUEUED' || connection.syncStatus === 'SYNCING'} onClick={onSync} title={syncBlocked ? 'A sincronização estará disponível em breve.' : 'Solicitar atualização da agenda'} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
            {(busy || (isTracking && trackingPhase !== 'REFRESHING')) && <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}<span>Sincronizar</span>
          </button>}
      {actions.canDisconnect && connection && <CalendarActionMenu label="Mais ações" disabled={busy} items={[{ label: 'Desconectar', icon: <Unplug className="h-3.5 w-3.5" aria-hidden="true" />, onSelect: () => onAskDisconnect(connection), destructive: true, focusTriggerBeforeSelect: true }]} />}
  </div>;
}
