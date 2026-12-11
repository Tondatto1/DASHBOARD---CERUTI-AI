import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, CircleAlert, CircleCheck, LoaderCircle, MessageCircle, RefreshCw } from 'lucide-react';
import { ApiError } from '../auth/api';
import {
  assertCalendarEventsBelongToMembership, calendarApiErrorMessage, calendarRetryAfterAt, calendarSyncReason, disconnectCalendar, getCalendarConnectionMe, getCalendarConnections, getCalendarEvents, getCalendarSyncStatus, getGoogleCalendarSources, saveGoogleCalendarSources,
  loadCalendarTeam, parseOAuthCallback, requestCalendarSync, startCalendarOAuth, toggleExpandedMembership,
  type CalendarConnectionDTO, type CalendarEventDTO, type CalendarProvider, type CalendarSyncStatusDTO, type CalendarSyncTrackingPhase, type GoogleCalendarSourceDTO,
} from '../calendar/api';
import { agentCampoWhatsAppUrl, confirmsAgentCampoCalendarConnection, verifyAgentCampoCalendarOAuthResult } from '../calendar/agent-campo-connect';
import type { OAuthCallbackResult } from '../calendar/oauth-callback';
import { calendarRangeContainsDate, formatCalendarRangeLabel, getCalendarRange, shiftCalendarPeriod, shiftCustomCalendarRange, type CalendarPeriod } from '../calendar/ranges';
import { filterCalendarEventsToRange } from '../calendar/events-presentation';
import { pollCalendarSyncStatus, type CalendarSyncPollResult } from '../calendar/sync-tracker';
import { sortTeamMembersForCurrentUser, type TeamMember } from '../dashboard/team';
import { CalendarSummaryCards } from './calendar/CalendarSummaryCards';
import { CalendarTeamFilters, type CalendarConnectionFilter } from './calendar/CalendarTeamFilters';
import { CalendarMemberRow } from './calendar/CalendarMemberRow';
import { CalendarDisconnectDialog, calendarProviderLabel } from './calendar/CalendarDisconnectDialog';
import { DashboardModal } from './DashboardModal';
import { showDashboardToast } from '../dashboard/toasts';
import { isOrganizationOwner, loadMembersWithSelfFallback } from '../dashboard/role-scope';

function GoogleCalendarSourcesDialog({ accessToken, organizationId, onClose, onSave, onUpdatePermissions, onCountChange }: {
  accessToken: string;
  organizationId: string;
  onClose: () => void;
  onSave: (input: { selectedCalendarIds: string[]; defaultWriteCalendarId?: string }) => Promise<void>;
  onUpdatePermissions: () => Promise<void>;
  onCountChange: (count: number) => void;
}) {
  const [sources, setSources] = useState<GoogleCalendarSourceDTO[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [defaultWriteCalendarId, setDefaultWriteCalendarId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingPermissions, setUpdatingPermissions] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [success, setSuccess] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPermissionRequired(false);
    void getGoogleCalendarSources(accessToken, organizationId, controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setSources(items);
      setSelected(items.filter((item) => item.selected).map((item) => item.calendarId));
      onCountChange(items.filter((item) => item.selected).length);
      const currentDefault = items.find((item) => item.selected && item.canWrite && item.defaultForWrites);
      setDefaultWriteCalendarId(currentDefault?.calendarId ?? '');
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      const scopeRequired = cause instanceof ApiError && cause.code === 'CALENDAR_CALENDAR_LIST_SCOPE_REQUIRED';
      setPermissionRequired(scopeRequired);
      setError(scopeRequired
        ? 'Autorize o acesso à lista de calendários do Google para selecionar outras agendas.'
        : calendarApiErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [accessToken, onCountChange, organizationId, reload]);

  const toggleSource = (calendarId: string, checked: boolean) => {
    setSelected((current) => checked ? current.includes(calendarId) ? current : [...current, calendarId] : current.filter((id) => id !== calendarId));
    if (!checked && defaultWriteCalendarId === calendarId) setDefaultWriteCalendarId('');
    setSuccess(false);
  };

  const save = async () => {
    if (saving || loading) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
    const defaultSource = sources.find((item) => item.calendarId === defaultWriteCalendarId);
    try {
      await onSave({
        selectedCalendarIds: selected,
        ...(defaultSource?.canWrite && selected.includes(defaultSource.calendarId) ? { defaultWriteCalendarId: defaultSource.calendarId } : {}),
      });
      setSuccess(true);
      setReload((value) => value + 1);
    } catch (cause) {
      setError(calendarApiErrorMessage(cause));
    } finally { setSaving(false); }
  };

  const updatePermissions = async () => {
    if (updatingPermissions) return;
    setUpdatingPermissions(true);
    setError(null);
    try { await onUpdatePermissions(); }
    catch (cause) { setError(calendarApiErrorMessage(cause)); setUpdatingPermissions(false); }
  };

  return <DashboardModal titleId="google-calendar-sources-title" dialogId="google-calendar-sources-dialog" onClose={onClose}>
    <div className="space-y-5">
      <header>
        <h2 id="google-calendar-sources-title" className="text-lg font-bold text-slate-950">Gerenciar calendários</h2>
        <p className="mt-1 text-sm leading-5 text-slate-600">Escolha quais agendas serão sincronizadas e qual poderá receber novos compromissos.</p>
      </header>
      {error && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">{error}</div>}
      {permissionRequired && <button type="button" onClick={() => void updatePermissions()} disabled={updatingPermissions} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60">
        {updatingPermissions ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}Atualizar permissões
      </button>}
      {loading ? <div role="status" className="flex items-center gap-2 py-6 text-sm text-slate-600"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />Carregando calendários…</div>
        : sources.length > 0 && <fieldset className="max-h-[48dvh] space-y-2 overflow-y-auto pr-1">
          <legend className="mb-2 text-sm font-semibold text-slate-800">Agendas disponíveis</legend>
          {sources.map((source) => <div key={source.calendarId} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
            <input type="checkbox" aria-label={`Sincronizar ${source.displayName}`} checked={selected.includes(source.calendarId)} disabled={!source.canRead || saving} onChange={(event) => toggleSource(source.calendarId, event.currentTarget.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 break-words text-sm font-semibold text-slate-900">{source.displayName || source.calendarId}{source.calendarId === defaultWriteCalendarId && <span aria-label="Calendário principal para novos compromissos" className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">Principal</span>}</span>
              <span className={`mt-0.5 block text-xs ${source.canWrite ? 'text-emerald-700' : 'text-slate-500'}`}>{!source.canRead ? 'Sem permissão de leitura' : source.canWrite ? 'Leitura e escrita' : 'Somente leitura'}</span>
              {source.canWrite && source.canRead && selected.includes(source.calendarId) && <span className="mt-2 flex items-center gap-2 text-xs font-medium text-slate-700">
                <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="default-google-calendar" value={source.calendarId} checked={defaultWriteCalendarId === source.calendarId} onChange={() => { setDefaultWriteCalendarId(source.calendarId); setSuccess(false); }} className="h-4 w-4 border-slate-300 text-emerald-600 focus:ring-emerald-600" />Padrão para novos compromissos</label>
              </span>}
            </span>
          </div>)}
        </fieldset>}
      {!loading && !error && sources.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-600">Nenhum calendário do Google disponível para esta conexão.</p>}
      {success && <p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Alterações salvas. As agendas selecionadas já estão sendo atualizadas.</p>}
      <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Fechar</button>
        <button type="button" onClick={() => void save()} disabled={loading || saving || permissionRequired || sources.length === 0} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#00a83e] px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}Salvar alterações</button>
      </footer>
    </div>
  </DashboardModal>;
}

interface CalendarViewProps {
  accessToken: string;
  organizationId: string;
  currentMembershipId: string;
  roles: readonly string[];
  currentUserName: string;
  initialOAuthCallback?: OAuthCallbackResult;
}
interface CalendarData {
  organizationId: string;
  members: TeamMember[];
  connections: CalendarConnectionDTO[];
  currentConnection: CalendarConnectionDTO | null;
}
interface AgendaState {
  key: string;
  events: CalendarEventDTO[];
  loading: boolean;
  error: string | null;
}
interface SyncTracking {
  organizationId: string;
  membershipId: string;
  trackingKey: string;
  jobId: string | null;
  phase: CalendarSyncTrackingPhase;
  snapshot: CalendarSyncStatusDTO | null;
}

function syncPhase(status: CalendarSyncStatusDTO['status']): CalendarSyncTrackingPhase {
  if (status === 'QUEUED') return 'QUEUED';
  if (status === 'SYNCING') return 'SYNCING';
  return status === 'SUCCEEDED' ? 'SUCCEEDED' : status === 'FAILED' || status === 'REAUTH_REQUIRED' ? 'FAILED' : 'REQUESTED';
}

function failedSyncMessage(result: Extract<CalendarSyncPollResult, { kind: 'failed' }>) {
  return result.snapshot.status === 'REAUTH_REQUIRED'
    ? 'Reconecte sua conta de calendário para continuar.'
    : 'Não foi possível sincronizar sua agenda.';
}

function dateInput(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function CalendarView({ accessToken, organizationId, currentMembershipId, roles, currentUserName, initialOAuthCallback }: CalendarViewProps) {
  const isOwner = isOrganizationOwner(roles);
  const [data, setData] = useState<CalendarData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CalendarConnectionFilter>('all');
  const [expandedMembershipId, setExpandedMembershipId] = useState<string | null>(null);
  const [calendarViewMode, setCalendarViewMode] = useState<'list' | 'calendar'>('calendar');
  const [period, setPeriod] = useState<CalendarPeriod>('month');
  const [rangeReference, setRangeReference] = useState(() => new Date());
  const [customFrom, setCustomFrom] = useState(() => dateInput(new Date()));
  const [customTo, setCustomTo] = useState(() => dateInput(new Date()));
  const [agendaReload, setAgendaReload] = useState(0);
  const [agendaState, setAgendaState] = useState<AgendaState | null>(null);
  const [syncTracking, setSyncTracking] = useState<SyncTracking | null>(null);
  const [syncPollAttempt, setSyncPollAttempt] = useState(0);
  const [busyMembershipId, setBusyMembershipId] = useState<string | null>(null);
  const [syncBlockedUntil, setSyncBlockedUntil] = useState<number | null>(null);
  const [syncClock, setSyncClock] = useState(() => Date.now());
  const [disconnectTarget, setDisconnectTarget] = useState<CalendarConnectionDTO | null>(null);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const [agentCampoSuccessOpen, setAgentCampoSuccessOpen] = useState(false);
  const [agentCampoWhatsAppHref, setAgentCampoWhatsAppHref] = useState<string | null>(null);
  const [googleCalendarSourcesOpen, setGoogleCalendarSourcesOpen] = useState(false);
  const [selectedGoogleCalendarCount, setSelectedGoogleCalendarCount] = useState<number | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null);
  const showToast = useCallback((kind: 'success' | 'error' | 'info' | 'warning', title: string, message: string) => {
    showDashboardToast({ kind, title, message });
  }, []);
  const actionInFlight = useRef(false);
  const syncRequestController = useRef<AbortController | null>(null);
  const lastToastedSyncStatus = useRef<CalendarSyncStatusDTO['status'] | null>(null);
  const lastProviderLimitToastKey = useRef<string | null>(null);
  const pendingAgendaSyncToast = useRef<{ trackingKey: string; agendaKey: string } | null>(null);
  const calendarOAuthCallback = useRef(initialOAuthCallback ?? (typeof window === 'undefined' ? null : parseOAuthCallback(window.location.href)));

  useEffect(() => () => syncRequestController.current?.abort(), [accessToken, currentMembershipId, organizationId]);

  useEffect(() => {
    if (data?.organizationId !== organizationId || data.currentConnection?.provider !== 'google' || data.currentConnection.status !== 'CONNECTED') {
      setSelectedGoogleCalendarCount(null);
      return undefined;
    }
    const controller = new AbortController();
    void getGoogleCalendarSources(accessToken, organizationId, controller.signal)
      .then((sources) => { if (!controller.signal.aborted) setSelectedGoogleCalendarCount(sources.filter((source) => source.selected).length); })
      .catch(() => { if (!controller.signal.aborted) setSelectedGoogleCalendarCount(null); });
    return () => controller.abort();
  }, [accessToken, data?.currentConnection?.connectedAt, data?.currentConnection?.provider, data?.currentConnection?.status, data?.organizationId, organizationId]);

  useEffect(() => {
    setSyncBlockedUntil(null);
  }, [currentMembershipId, organizationId]);

  useEffect(() => {
    if (syncBlockedUntil === null) return undefined;
    const timer = window.setTimeout(() => {
      setSyncClock(Date.now());
      setSyncBlockedUntil(null);
    }, Math.max(0, syncBlockedUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [syncBlockedUntil]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setExpandedMembershipId(null);
    setAgendaState(null);
    setSyncTracking(null);
    setSyncPollAttempt(0);
    setIsLoading(true);
    setLoadError(null);
    setActionFeedback(null);
    setDisconnectTarget(null);
    setDisconnectError(null);
    if (calendarOAuthCallback.current) setActionFeedback({ kind: 'info', message: 'Confirmando a conexão com o provedor…' });
    const callback = calendarOAuthCallback.current;
    const agentCampoSuccessCallback = callback?.source === 'AGENT_CAMPO' && callback.feedback.status === 'success';
    if (agentCampoSuccessCallback) {
      if (!callback.resultToken) {
        calendarOAuthCallback.current = null;
        setActionFeedback({ kind: 'error', message: 'Não foi possível confirmar esta tentativa. Volte ao Agent Campo e solicite um novo link.' });
      } else {
        void verifyAgentCampoCalendarOAuthResult(accessToken, organizationId, callback.resultToken, controller.signal)
          .then((result) => {
            if (controller.signal.aborted) return;
            calendarOAuthCallback.current = null;
            if (confirmsAgentCampoCalendarConnection(result, callback.feedback.provider)) {
              setAgentCampoWhatsAppHref(agentCampoWhatsAppUrl(result.whatsappReturnUrl));
              setAgentCampoSuccessOpen(true);
              setActionFeedback(null);
            } else {
              setActionFeedback({ kind: 'error', message: 'O retorno do provedor chegou, mas a conexão desta tentativa ainda não foi confirmada. Atualize em instantes ou solicite um novo link pelo Agent Campo.' });
            }
          })
          .catch((error: unknown) => {
            if (controller.signal.aborted) return;
            calendarOAuthCallback.current = null;
            setActionFeedback({ kind: 'error', message: calendarApiErrorMessage(error) || 'Não foi possível confirmar a conexão desta tentativa.' });
          });
      }
    }
    void Promise.all([
      loadMembersWithSelfFallback({ roles, own: { membershipId: currentMembershipId, name: currentUserName, roles } }, () =>
        loadCalendarTeam(accessToken, organizationId, controller.signal, { roles, membershipId: currentMembershipId, name: currentUserName }))
        .then(({ members, error }) => {
          if (error && !controller.signal.aborted) setActionFeedback({ kind: 'error', message: 'Não foi possível carregar a lista completa da equipe. Sua agenda individual continua disponível.' });
          return members;
        }),
      isOwner ? getCalendarConnections(accessToken, organizationId, controller.signal) : Promise.resolve([]),
      getCalendarConnectionMe(accessToken, organizationId, controller.signal),
    ]).then(([members, allConnections, currentConnection]) => {
      if (controller.signal.aborted) return;
      const activeMembers = sortTeamMembersForCurrentUser(
        members.filter((member) => member.membershipStatus === 'ACTIVE'),
        currentMembershipId,
      );
      const activeMembershipIds = new Set(activeMembers.map((member) => member.membershipId));
      if (currentConnection && currentConnection.membershipId !== currentMembershipId) {
        throw new ApiError('A conexão retornada não pertence à membership atual.', 502, 'INVALID_API_RESPONSE');
      }
      const connectionByProvider = new Map<string, CalendarConnectionDTO>();
      for (const connection of allConnections) {
        if (activeMembershipIds.has(connection.membershipId)) {
          connectionByProvider.set(`${connection.membershipId}:${connection.provider}`, connection);
        }
      }
      if (currentConnection) connectionByProvider.set(`${currentConnection.membershipId}:${currentConnection.provider}`, currentConnection);
      const mergedConnections = [...connectionByProvider.values()];
      setData({ organizationId, members: activeMembers, connections: mergedConnections, currentConnection });
      if (callback && !agentCampoSuccessCallback) {
        calendarOAuthCallback.current = null;
        const confirmed = currentConnection?.membershipId === currentMembershipId && currentConnection.provider === callback.feedback.provider && currentConnection.status === 'CONNECTED';
        if (callback.feedback.status === 'success' && confirmed) {
          setActionFeedback({ kind: 'success', message: `Conta ${callback.feedback.provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook'} conectada.` });
        } else if (callback.feedback.status === 'success') {
          setActionFeedback({ kind: 'error', message: 'O provedor retornou, mas a conexão ainda não foi confirmada. Atualize em instantes.' });
        } else {
          setActionFeedback({ kind: 'error', message: 'Não foi possível concluir a conexão. Verifique sua conta e tente novamente.' });
        }
      }
      if (currentConnection?.status === 'CONNECTED' && (currentConnection.syncStatus === 'QUEUED' || currentConnection.syncStatus === 'SYNCING')) {
        setSyncTracking({ organizationId, membershipId: currentMembershipId, trackingKey: `observed:${organizationId}:${currentMembershipId}:${Date.now()}`, jobId: null, phase: syncPhase(currentConnection.syncStatus), snapshot: null });
        setSyncPollAttempt((value) => value + 1);
      }
      setIsLoading(false);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setLoadError(calendarApiErrorMessage(error));
      if (calendarOAuthCallback.current && !agentCampoSuccessCallback) {
        calendarOAuthCallback.current = null;
        setActionFeedback({ kind: 'error', message: calendarApiErrorMessage(error) });
      }
      setIsLoading(false);
    });
    return () => controller.abort();
  }, [accessToken, currentMembershipId, currentUserName, isOwner, organizationId, reload, roles]);

  const connectionsByMembership = useMemo(() => {
    const grouped = new Map<string, CalendarConnectionDTO[]>();
    for (const connection of data?.organizationId === organizationId ? data.connections : []) {
      const current = grouped.get(connection.membershipId) ?? [];
      current.push(connection);
      grouped.set(connection.membershipId, current);
    }
    return grouped;
  }, [data, organizationId]);
  const members = useMemo(() => data?.organizationId === organizationId ? data.members : [], [data, organizationId]);
  const connectedMembershipIds = useMemo(() => {
    const connected = new Set<string>();
    for (const member of members) {
      const connections = connectionsByMembership.get(member.membershipId) ?? [];
      if (connections.some((connection) => connection.status === 'CONNECTED' && connection.syncStatus !== 'REAUTH_REQUIRED')) {
        connected.add(member.membershipId);
      }
    }
    return connected;
  }, [connectionsByMembership, members]);
  const reauthMembershipIds = useMemo(() => {
    const reauthRequired = new Set<string>();
    for (const member of members) {
      const connections = connectionsByMembership.get(member.membershipId) ?? [];
      if (connections.some((connection) => connection.status === 'REAUTH_REQUIRED' || connection.syncStatus === 'REAUTH_REQUIRED')) {
        reauthRequired.add(member.membershipId);
      }
    }
    return reauthRequired;
  }, [connectionsByMembership, members]);
  const connectedCount = connectedMembershipIds.size;
  const pendingConnectionCount = Math.max(0, members.length - connectedCount - reauthMembershipIds.size);
  const counts = useMemo(() => ({ all: members.length, connected: connectedCount, pending: pendingConnectionCount, reauth: reauthMembershipIds.size }), [connectedCount, members.length, pendingConnectionCount, reauthMembershipIds.size]);
  const visibleMembers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
    return members.filter((member) => {
      const connected = connectedMembershipIds.has(member.membershipId);
      const reauthRequired = reauthMembershipIds.has(member.membershipId);
      if (filter === 'connected' && !connected) return false;
      if (filter === 'pending' && (connected || reauthRequired)) return false;
      if (filter === 'reauth' && !reauthRequired) return false;
      return member.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery);
    });
  }, [connectedMembershipIds, filter, members, query, reauthMembershipIds]);

  let calendarRange: { from: string; to: string } | null = null;
  let rangeError: string | null = null;
  try {
    calendarRange = getCalendarRange(period, rangeReference, period === 'custom' ? { from: customFrom, to: customTo } : undefined);
  } catch (error) {
    rangeError = error instanceof Error ? error.message : 'Intervalo de datas inválido.';
  }
  const agendaKey = expandedMembershipId && calendarRange
    ? `${organizationId}:${expandedMembershipId}:${calendarRange.from}:${calendarRange.to}` : null;
  const syncAgendaContext = useRef<{ agendaKey: string | null; membershipId: string | null }>({ agendaKey: null, membershipId: null });
  syncAgendaContext.current = { agendaKey, membershipId: expandedMembershipId };
  const rangeLabel = calendarRange ? formatCalendarRangeLabel(period, calendarRange) : 'Intervalo inválido';
  const todayDisabled = period === 'month'
    ? dateInput(rangeReference) === dateInput(new Date())
    : calendarRange ? calendarRangeContainsDate(calendarRange, new Date()) : false;

  const navigatePeriod = (direction: -1 | 1) => {
    if (period === 'custom') {
      try {
        const shifted = shiftCustomCalendarRange(customFrom, customTo, direction);
        setCustomFrom(shifted.from);
        setCustomTo(shifted.to);
      } catch {
        // Invalid custom ranges remain visible and can be corrected with the date inputs.
      }
      return;
    }
    setRangeReference((current) => shiftCalendarPeriod(current, period, direction));
  };
  const goToToday = () => {
    const today = new Date();
    setRangeReference(today);
    if (period === 'custom') {
      const todayValue = dateInput(today);
      setCustomFrom(todayValue);
      setCustomTo(todayValue);
    }
  };
  const goToCalendarDate = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    const selected = new Date(year!, month! - 1, day!, 12);
    setRangeReference(selected);
    if (period === 'custom') {
      setCustomFrom(value);
      setCustomTo(value);
    }
  };

  useEffect(() => {
    if (!expandedMembershipId || !calendarRange || !agendaKey) {
      setAgendaState(null);
      return undefined;
    }
    const controller = new AbortController();
    setAgendaState({ key: agendaKey, events: [], loading: true, error: null });
    void getCalendarEvents(accessToken, organizationId, {
      from: calendarRange.from, to: calendarRange.to, membershipId: expandedMembershipId,
    }, controller.signal).then((events) => {
      if (controller.signal.aborted) return;
      const scopedEvents = assertCalendarEventsBelongToMembership(events, expandedMembershipId);
      scopedEvents.sort((left, right) => new Date(left.start.kind === 'date' ? `${left.start.date}T00:00:00` : left.start.dateTime).getTime()
        - new Date(right.start.kind === 'date' ? `${right.start.date}T00:00:00` : right.start.dateTime).getTime());
      setAgendaState({ key: agendaKey, events: filterCalendarEventsToRange(scopedEvents, calendarRange), loading: false, error: null });
      const pending = pendingAgendaSyncToast.current;
      if (pending?.agendaKey === agendaKey) {
        pendingAgendaSyncToast.current = null;
        setSyncTracking((current) => current?.trackingKey === pending.trackingKey ? { ...current, phase: 'SUCCEEDED' } : current);
        showToast('success', 'Sincronização concluída', 'Seus compromissos estão atualizados.');
      }
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setAgendaState({ key: agendaKey, events: [], loading: false, error: calendarApiErrorMessage(error) });
      const pending = pendingAgendaSyncToast.current;
      if (pending?.agendaKey === agendaKey) {
        pendingAgendaSyncToast.current = null;
        setSyncTracking((current) => current?.trackingKey === pending.trackingKey ? { ...current, phase: 'SUCCEEDED' } : current);
        showToast('error', 'Não foi possível atualizar o Calendar', calendarApiErrorMessage(error));
      }
    });
    return () => controller.abort();
  }, [accessToken, agendaKey, agendaReload, calendarRange?.from, calendarRange?.to, expandedMembershipId, organizationId]);

  useEffect(() => {
    const pending = pendingAgendaSyncToast.current;
    if (!pending) return;
    if (agendaKey && expandedMembershipId === currentMembershipId) {
      pending.agendaKey = agendaKey;
      return;
    }
    pendingAgendaSyncToast.current = null;
    setSyncTracking((current) => current?.trackingKey === pending.trackingKey ? { ...current, phase: 'SUCCEEDED' } : current);
    showToast('success', 'Sincronização concluída', 'Seus compromissos estão atualizados.');
  }, [agendaKey, currentMembershipId, expandedMembershipId, showToast]);

  useEffect(() => {
    const callback = calendarOAuthCallback.current;
    if (!callback) return;
    const cleanUrl = new URL(callback.cleanUrl, window.location.href);
    cleanUrl.searchParams.set('tab', 'calendario');
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }, []);

  const runAction = useCallback(async (task: () => Promise<void>, successMessage?: string) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusyMembershipId(currentMembershipId);
    setActionFeedback(null);
    try {
      await task();
      if (successMessage) setActionFeedback({ kind: 'success', message: successMessage });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setActionFeedback({ kind: 'error', message: calendarApiErrorMessage(error) });
    } finally {
      actionInFlight.current = false;
      setBusyMembershipId(null);
    }
  }, [currentMembershipId]);

  const connect = (provider: CalendarProvider) => void runAction(async () => {
    const result = await startCalendarOAuth(accessToken, organizationId, provider);
    window.location.assign(result.authorizationUrl);
  });
  const sync = () => void runAction(async () => {
    const controller = new AbortController();
    syncRequestController.current = controller;
    const trackingKey = crypto.randomUUID();
    setSyncTracking({ organizationId, membershipId: currentMembershipId, trackingKey, jobId: null, phase: 'REQUESTING', snapshot: null });
    try {
      const accepted = await requestCalendarSync(accessToken, organizationId, crypto.randomUUID(), controller.signal);
      if (controller.signal.aborted) return;
      if (accepted.reason === 'SYNC_RECENTLY_COMPLETED') {
        setSyncTracking(null);
        await refreshOwnCalendarConnection(controller.signal);
        if (controller.signal.aborted) return;
        setAgendaReload((value) => value + 1);
        showToast('success', 'Agenda já atualizada', 'Uma sincronização recente concluiu a atualização desta agenda.');
        return;
      }
      const acceptedPhase = accepted.status === 'SYNCING' ? 'SYNCING' : accepted.status === 'FAILED' ? 'REQUESTED' : 'QUEUED';
      setSyncTracking({ organizationId, membershipId: currentMembershipId, trackingKey, jobId: accepted.jobId, phase: acceptedPhase, snapshot: null });
      lastToastedSyncStatus.current = accepted.status;
      if (accepted.reason === 'PROVIDER_RATE_LIMIT') {
        lastProviderLimitToastKey.current = accepted.jobId;
        if (accepted.retryAfterSeconds !== undefined) {
          const retryAt = Date.now() + accepted.retryAfterSeconds * 1000;
          setSyncBlockedUntil(retryAt);
          setSyncClock(Date.now());
        }
        showToast('warning', 'Limite temporário do provedor', 'O provedor da agenda limitou as solicitações. A atualização será retomada respeitando o prazo informado por ele.');
      } else {
        showToast('info', accepted.reason === 'JOB_ALREADY_RUNNING' ? 'Sincronização em andamento' : 'Agenda na fila', accepted.reason === 'JOB_ALREADY_RUNNING'
          ? 'Já existe uma atualização desta agenda. Vou acompanhar o mesmo processo.'
          : 'A agenda será atualizada em instantes.');
      }
      setSyncPollAttempt((value) => value + 1);
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = calendarSyncReason(error);
      if (reason === 'LOCAL_COOLDOWN') {
        const now = Date.now();
        const serverRetryAt = error instanceof ApiError ? calendarRetryAfterAt(error.retryAfter, now) : null;
        const retryDelayMs = serverRetryAt === null ? 20_000 : Math.min(30_000, Math.max(0, serverRetryAt - now));
        setSyncBlockedUntil(now + retryDelayMs);
        setSyncClock(now);
        setSyncTracking(null);
        showToast('warning', 'Só um instante', 'Você poderá atualizar esta agenda novamente em alguns segundos.');
        return;
      }
      if (reason === 'PROVIDER_RATE_LIMIT' || (error instanceof ApiError && error.status === 429)) {
        const providerLimit = reason === 'PROVIDER_RATE_LIMIT';
        const retryAt = error instanceof ApiError ? calendarRetryAfterAt(error.retryAfter) : null;
        setSyncBlockedUntil(providerLimit ? retryAt : null);
        setSyncClock(Date.now());
        setSyncTracking(null);
        showToast('warning', providerLimit ? 'Limite temporário do provedor' : 'Limite temporário de solicitações', providerLimit
          ? retryAt ? 'O provedor da agenda pediu uma pausa. Tentaremos novamente após o período informado.' : 'O provedor da agenda pediu uma pausa. Tente novamente em instantes.'
          : 'O serviço recebeu muitas solicitações em pouco tempo. Tente novamente em instantes.');
        return;
      }
      if (reason === 'SYNC_RECENTLY_COMPLETED') {
        setSyncTracking(null);
        showToast('success', 'Agenda já atualizada', 'Uma sincronização recente já concluiu a atualização desta agenda.');
        return;
      }
      if (reason === 'JOB_ALREADY_RUNNING') {
        try {
          const latest = await getCalendarSyncStatus(accessToken, organizationId, controller.signal);
          if (controller.signal.aborted) return;
          if (latest.status === 'QUEUED' || latest.status === 'SYNCING') {
            setSyncTracking({ organizationId, membershipId: currentMembershipId, trackingKey: `observed:${organizationId}:${currentMembershipId}:${Date.now()}`, jobId: null, phase: syncPhase(latest.status), snapshot: latest });
            setSyncPollAttempt((value) => value + 1);
          } else setSyncTracking(null);
          showToast('info', 'Sincronização em andamento', 'Já existe uma atualização desta agenda. Vou acompanhar o mesmo processo.');
        } catch {
          setSyncTracking(null);
          showToast('error', 'Não foi possível acompanhar a sincronização', 'Tente consultar o estado da agenda novamente em instantes.');
        }
        return;
      }
      setSyncTracking(null);
      showToast('error', 'Não foi possível solicitar a sincronização', calendarApiErrorMessage(error));
      return;
    } finally {
      if (syncRequestController.current === controller) syncRequestController.current = null;
    }
  });
  const checkSyncStatus = () => {
    if (!syncTracking || syncTracking.organizationId !== organizationId || syncTracking.membershipId !== currentMembershipId || (syncTracking.phase !== 'TIMED_OUT' && syncTracking.phase !== 'ERROR')) return;
    setSyncTracking((current) => current?.trackingKey === syncTracking.trackingKey ? { ...current, phase: 'REQUESTED', snapshot: null } : current);
    setSyncPollAttempt((value) => value + 1);
    showToast('info', 'Consultando sincronização', 'Estou verificando o estado da atualização da agenda.');
  };
  const updateGoogleCalendarPermissions = async () => {
    const result = await startCalendarOAuth(accessToken, organizationId, 'google');
    window.location.assign(result.authorizationUrl);
  };
  const saveCalendarSources = async (input: { selectedCalendarIds: string[]; defaultWriteCalendarId?: string }) => {
    await saveGoogleCalendarSources(accessToken, organizationId, input);
    setSelectedGoogleCalendarCount(input.selectedCalendarIds.length);
    setReload((value) => value + 1);
    setAgendaReload((value) => value + 1);
  };
  const disconnectBusy = disconnectTarget !== null && busyMembershipId === currentMembershipId;
  const closeDisconnectDialog = () => {
    if (actionInFlight.current) return;
    setDisconnectTarget(null);
    setDisconnectError(null);
  };
  const disconnect = async () => {
    const target = disconnectTarget;
    if (!target || actionInFlight.current) return;
    actionInFlight.current = true;
    setBusyMembershipId(currentMembershipId);
    setDisconnectError(null);
    setActionFeedback(null);
    try {
      if (data?.currentConnection?.provider !== target.provider) {
        throw new ApiError('A conexão mudou. Atualize o calendário antes de tentar novamente.', 409, 'CALENDAR_CONNECTION_CHANGED');
      }
      await disconnectCalendar(accessToken, organizationId, target.provider);
      setSyncTracking(null);
      pendingAgendaSyncToast.current = null;
      setAgendaState(null);
      setAgendaReload((value) => value + 1);
      setData((current) => current?.organizationId === organizationId
        ? {
          ...current,
          currentConnection: current.currentConnection?.provider === target.provider
            ? current.connections.find((item) => item.membershipId === target.membershipId && item.provider !== target.provider) ?? null
            : current.currentConnection,
          connections: current.connections.filter((item) => item.membershipId !== target.membershipId || item.provider !== target.provider),
        }
        : current);
      setDisconnectTarget(null);
      showToast('success', 'Conta desconectada', `O ${calendarProviderLabel(target.provider)} foi desconectado com sucesso.`);
    } catch (error) {
      setDisconnectError(`Não foi possível desconectar ${calendarProviderLabel(target.provider)}. ${calendarApiErrorMessage(error)}`);
    } finally {
      actionInFlight.current = false;
      setBusyMembershipId(null);
    }
  };

  const reloadEvents = () => setAgendaReload((value) => value + 1);
  const ownConnection = data?.organizationId === organizationId ? data.currentConnection : null;
  const visibleAgenda = agendaState?.key === agendaKey ? agendaState : null;

  const updateOwnSyncSnapshot = useCallback((snapshot: CalendarSyncStatusDTO) => {
    setData((current) => {
      if (!current || current.organizationId !== organizationId || !current.currentConnection) return current;
      const updatedConnection = {
        ...current.currentConnection,
        syncStatus: snapshot.status,
        lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
        lastErrorCode: snapshot.lastErrorCode,
      };
      return {
        ...current,
        currentConnection: updatedConnection,
        connections: current.connections.map((item) => item.membershipId === currentMembershipId && item.provider === updatedConnection.provider ? updatedConnection : item),
      };
    });
  }, [currentMembershipId, organizationId]);

  const refreshOwnCalendarConnection = useCallback(async (signal: AbortSignal) => {
    const [connections, ownConnection] = await Promise.all([
      isOwner ? getCalendarConnections(accessToken, organizationId, signal) : Promise.resolve([]),
      getCalendarConnectionMe(accessToken, organizationId, signal),
    ]);
    if (signal.aborted) return;
    if (ownConnection && ownConnection.membershipId !== currentMembershipId) {
      throw new ApiError('A conexão retornada não pertence à membership atual.', 502, 'INVALID_API_RESPONSE');
    }
    setData((current) => {
      if (!current || current.organizationId !== organizationId) return current;
      const activeMembershipIds = new Set(current.members.map((member) => member.membershipId));
      const scopedConnections = connections.filter((item) => activeMembershipIds.has(item.membershipId) && item.membershipId !== currentMembershipId);
      const ownConnectionsByProvider = new Map(connections
        .filter((item) => activeMembershipIds.has(item.membershipId) && item.membershipId === currentMembershipId)
        .map((item) => [item.provider, item]));
      if (ownConnection) ownConnectionsByProvider.set(ownConnection.provider, ownConnection);
      scopedConnections.push(...ownConnectionsByProvider.values());
      return { ...current, connections: scopedConnections, currentConnection: ownConnection };
    });
  }, [accessToken, currentMembershipId, isOwner, organizationId]);

  const syncTrackingKey = syncTracking?.organizationId === organizationId && syncTracking.membershipId === currentMembershipId ? syncTracking.trackingKey : null;
  useEffect(() => {
    const tracking = syncTracking;
    if (!tracking || tracking.organizationId !== organizationId || tracking.membershipId !== currentMembershipId || !syncTrackingKey
      || (tracking.phase !== 'REQUESTED' && tracking.phase !== 'QUEUED' && tracking.phase !== 'SYNCING')) return undefined;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted;
    void pollCalendarSyncStatus((signal) => getCalendarSyncStatus(accessToken, organizationId, signal, tracking.jobId), {
      signal: controller.signal,
      initialSnapshot: tracking.snapshot ?? undefined,
      timeoutMs: 45_000,
      onStatus: (snapshot) => {
        if (!isCurrent()) return;
        const providerLimitToastKey = snapshot.jobId ?? tracking.trackingKey;
        if (snapshot.lastErrorCode === 'CALENDAR_PROVIDER_RATE_LIMITED' && lastProviderLimitToastKey.current !== providerLimitToastKey) {
          lastProviderLimitToastKey.current = providerLimitToastKey;
          showToast('warning', 'Limite temporário do provedor', 'O provedor da agenda limitou as solicitações. A atualização será retomada respeitando o prazo informado por ele.');
        }
        if ((snapshot.status === 'QUEUED' || snapshot.status === 'SYNCING') && lastToastedSyncStatus.current !== snapshot.status) {
          lastToastedSyncStatus.current = snapshot.status;
          if (snapshot.status === 'QUEUED') showToast('info', 'Agenda na fila', 'A atualização começará em instantes.');
          else showToast('info', 'Sincronizando agenda', 'O provedor está atualizando seus compromissos.');
        }
        updateOwnSyncSnapshot(snapshot);
        setSyncTracking((current) => current?.organizationId === organizationId && current.trackingKey === tracking.trackingKey
          ? { ...current, phase: syncPhase(snapshot.status), snapshot }
          : current);
      },
    }).then(async (result) => {
      if (!isCurrent() || result.kind === 'aborted') return;
      if (result.kind === 'succeeded') {
        setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'REFRESHING', snapshot: result.snapshot } : current);
        try {
          await refreshOwnCalendarConnection(controller.signal);
          if (!isCurrent()) return;
          const agendaContext = syncAgendaContext.current;
          const shouldWaitForEvents = Boolean(agendaContext.agendaKey && agendaContext.membershipId === currentMembershipId);
          if (shouldWaitForEvents) pendingAgendaSyncToast.current = { trackingKey: tracking.trackingKey, agendaKey: agendaContext.agendaKey! };
          else {
            setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'SUCCEEDED', snapshot: result.snapshot } : current);
            showToast('success', 'Sincronização concluída', 'Seus compromissos estão atualizados.');
          }
        } catch (error) {
          if (!isCurrent()) return;
          setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'SUCCEEDED', snapshot: result.snapshot } : current);
          showToast('error', 'Não foi possível atualizar o Calendar', calendarApiErrorMessage(error));
        }
        if (isCurrent()) setAgendaReload((value) => value + 1);
      } else if (result.kind === 'failed') {
        updateOwnSyncSnapshot(result.snapshot);
        setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'FAILED', snapshot: result.snapshot } : current);
        showToast('error', failedSyncMessage(result), 'Verifique a conexão do Calendar e tente novamente.');
      } else if (result.kind === 'timeout') {
        if (result.snapshot) updateOwnSyncSnapshot(result.snapshot);
        setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'TIMED_OUT', snapshot: result.snapshot } : current);
        showToast('warning', 'A sincronização está demorando', 'A atualização segue em andamento. Você pode consultar o estado novamente em instantes.');
      } else if (result.kind === 'error') {
        setSyncTracking((current) => current?.trackingKey === tracking.trackingKey ? { ...current, phase: 'ERROR' } : current);
        showToast('error', 'Não foi possível acompanhar a sincronização', calendarApiErrorMessage(result.error));
      }
    });
    return () => controller.abort();
  // syncPollAttempt restarts a bounded status check without submitting a second job.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, currentMembershipId, organizationId, refreshOwnCalendarConnection, showToast, syncTrackingKey, syncPollAttempt, updateOwnSyncSnapshot]);

  useEffect(() => {
    if (!actionFeedback || actionFeedback.kind === 'error') return undefined;
    const timer = window.setTimeout(() => setActionFeedback((current) => current === actionFeedback ? null : current), actionFeedback.kind === 'info' ? 3_500 : 6_000);
    return () => window.clearTimeout(timer);
  }, [actionFeedback]);

  return (
    <section aria-label={isOwner ? 'Calendário da organização' : 'Minha agenda'} className="min-w-0 w-full space-y-3 sm:space-y-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-[22px]">Calendário</h1>
        <p className="text-[13px] text-slate-600 sm:text-sm">{isOwner ? 'Acompanhe as conexões e os compromissos compartilhados da equipe.' : 'Consulte seus compromissos e gerencie sua conexão de calendário.'}</p>
      </header>
      {isOwner && data?.organizationId === organizationId && <CalendarSummaryCards connected={connectedCount} pending={pendingConnectionCount} total={members.length} />}
      {actionFeedback && <div role={actionFeedback.kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${actionFeedback.kind === 'error' ? 'border-red-200 bg-red-50 text-red-800' : actionFeedback.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
        {actionFeedback.kind === 'success' ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : actionFeedback.kind === 'error' ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />}{actionFeedback.message}
      </div>}

      <section aria-labelledby="calendar-team-title" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3">
          <h2 id="calendar-team-title" className="sr-only">{isOwner ? 'Colaboradores e agendas' : 'Minha agenda'}</h2>
          {isOwner && data?.organizationId === organizationId && <CalendarTeamFilters query={query} onQueryChange={setQuery} filter={filter} onFilterChange={setFilter} counts={counts} />}
        </div>
        {isLoading && <div role="status" aria-label="Carregando colaboradores" className="space-y-3 p-4 sm:p-5">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}</div>}
        {!isLoading && loadError && <div role="alert" className="m-4 flex flex-col items-center rounded-xl border border-red-200 bg-red-50 px-4 py-7 text-center sm:m-5"><CircleAlert className="h-5 w-5 text-red-600" /><p className="mt-2 text-sm font-medium text-red-800">{loadError}</p><button type="button" onClick={() => setReload((value) => value + 1)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-red-700 shadow-sm"><RefreshCw className="h-3.5 w-3.5" />Tentar novamente</button></div>}
        {!isLoading && !loadError && data?.organizationId === organizationId && members.length === 0 && <div className="flex flex-col items-center px-4 py-12 text-center"><span className="rounded-2xl bg-slate-50 p-3 text-slate-400"><CalendarDays className="h-6 w-6" /></span><p className="mt-3 text-sm font-medium text-slate-700">Nenhum colaborador ativo nesta organização</p><p className="mt-1 text-xs text-slate-500">Os membros ativos aparecerão aqui quando estiverem disponíveis.</p></div>}
        {!isLoading && !loadError && data?.organizationId === organizationId && members.length > 0 && <div className="divide-y divide-slate-100">
          {visibleMembers.length === 0 && <div className="m-3 rounded-xl border border-dashed border-slate-200 px-4 py-9 text-center sm:m-4"><p className="text-sm font-medium text-slate-700">Nenhum colaborador encontrado</p><p className="mt-1 text-xs text-slate-500">Ajuste a busca ou o filtro selecionado.</p></div>}
          {visibleMembers.map((member, index) => {
            const connections = connectionsByMembership.get(member.membershipId) ?? [];
            const preferredProvider = member.membershipId === currentMembershipId ? data?.currentConnection?.provider : undefined;
            const connection = connections.find((item) => item.provider === preferredProvider) ?? connections[0] ?? null;
            const expanded = expandedMembershipId === member.membershipId;
            const rowAgenda = expanded ? visibleAgenda : null;
            const canManageGoogleCalendars = member.membershipId === currentMembershipId && connection?.provider === 'google' && connection.status === 'CONNECTED';
            return <CalendarMemberRow key={member.membershipId} member={member} peerNames={members.map((item) => item.name)} index={index} connection={connection} connections={connections} currentMembershipId={currentMembershipId} expanded={expanded}
              events={rowAgenda?.events ?? []} eventLoading={rangeError ? false : Boolean(expanded && (!rowAgenda || rowAgenda.loading))} eventError={rangeError ?? rowAgenda?.error ?? null}
              period={period} customFrom={customFrom} customTo={customTo} busy={busyMembershipId === currentMembershipId} syncBlocked={syncBlockedUntil !== null && syncClock < syncBlockedUntil}
              rangeLabel={rangeLabel} rangeFrom={calendarRange?.from ?? ''} selectedDate={dateInput(rangeReference)} calendarViewMode={calendarViewMode} onCalendarViewModeChange={setCalendarViewMode} navigationDisabled={!calendarRange} todayDisabled={todayDisabled} retryableError={!rangeError} onPrevious={() => navigatePeriod(-1)} onNext={() => navigatePeriod(1)} onToday={goToToday} onDateSelect={goToCalendarDate}
              trackingPhase={member.membershipId === currentMembershipId && syncTracking?.organizationId === organizationId && syncTracking.membershipId === currentMembershipId ? syncTracking.phase : null} onCheckSyncStatus={checkSyncStatus}
              onToggleAgenda={() => setExpandedMembershipId((current) => toggleExpandedMembership(current, member.membershipId))}
              onConnect={connect} onSync={sync} onAskDisconnect={(connection) => { setActionFeedback(null); setDisconnectError(null); setDisconnectTarget(connection); }}
              onManageCalendars={canManageGoogleCalendars ? () => setGoogleCalendarSourcesOpen(true) : undefined} selectedCalendarCount={selectedGoogleCalendarCount}
              onPeriodChange={setPeriod} onCustomFromChange={setCustomFrom} onCustomToChange={setCustomTo} onRetryEvents={reloadEvents} />;
          })}
        </div>}
      </section>
      {googleCalendarSourcesOpen && <GoogleCalendarSourcesDialog accessToken={accessToken} organizationId={organizationId} onClose={() => setGoogleCalendarSourcesOpen(false)} onSave={saveCalendarSources} onUpdatePermissions={updateGoogleCalendarPermissions} onCountChange={setSelectedGoogleCalendarCount} />}
      {disconnectTarget && <CalendarDisconnectDialog connection={disconnectTarget} busy={disconnectBusy} error={disconnectError} onClose={closeDisconnectDialog} onConfirm={() => void disconnect()} />}
      {agentCampoSuccessOpen && <DashboardModal titleId="agent-campo-calendar-success-title" dialogId="agent-campo-calendar-success-dialog" onClose={() => setAgentCampoSuccessOpen(false)}>
        <div className="flex flex-col items-center text-center">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00a83e]"><CheckCircle2 aria-hidden="true" className="h-7 w-7" /></div>
          <h2 id="agent-campo-calendar-success-title" className="text-xl font-bold tracking-tight text-slate-950">Calendário conectado! ✅</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">Sua agenda do Google foi conectada ao Ceruti com sucesso. Agora você pode consultar e organizar seus compromissos diretamente pelo WhatsApp. Deseja voltar para o agente?</p>
          {agentCampoWhatsAppHref ? <a href={agentCampoWhatsAppHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"><MessageCircle aria-hidden="true" className="h-4 w-4" />Sim, voltar ao WhatsApp</a>
            : <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-5 text-slate-600">O link de retorno para o WhatsApp não está disponível nesta confirmação. Você pode continuar no Dashboard.</p>}
          <button type="button" onClick={() => setAgentCampoSuccessOpen(false)} className={`${agentCampoWhatsAppHref ? 'mt-2' : 'mt-4'} min-h-11 w-full rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}>Não, continuar no Dashboard</button>
        </div>
      </DashboardModal>}
    </section>
  );
}
