import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, CalendarDays, Check, ChevronDown, MessageSquareText, RefreshCw, Search, ShieldAlert, Target, Users, LoaderCircle } from 'lucide-react';

import { getDashboardMonitoring, getTeamMembers } from '../auth/api';
import { loadAllTeamMembers, sortMonitoringMembers, teamPhoneDisplay, type TeamMember } from '../dashboard/team';
import {
  monitoringErrorState,
  monitoringMemberPickerLayout,
  monitoringObjectionSummary,
  type DashboardMonitoring,
  type DashboardMonitoringPeriod,
  monitoringPeriodCountLabel,
  monitoringPeriodLabel,
  type MonitoringErrorState,
} from '../dashboard/monitoring';
import { LoadingSkeleton } from './LoadingSkeleton';
import { dashboardKeys, dashboardKeysInclude } from '../dashboard/keys';
import { dashboardDataCache } from '../dashboard/cache';
import { shouldRefreshConversationHistory, subscribeDashboardInvalidation } from '../dashboard/events';
import { PeriodSelector } from './PeriodSelector';
import { isOrganizationOwner, loadMembersWithSelfFallback, teamMemberFromActiveMembership } from '../dashboard/role-scope';
import { formatPhoneE164 } from '../dashboard/phone-format';
import { formatFullName, formatShortName, getInitials } from '../dashboard/user-name';

const ConversationHistoryDialog = lazy(() => import('./ConversationHistoryDialog').then((module) => ({ default: module.ConversationHistoryDialog })));

interface MonitoringProps {
  accessToken: string;
  organizationId: string;
  roles?: readonly string[];
  currentMembershipId?: string;
  currentUserName?: string;
  monitoringPeriod: DashboardMonitoringPeriod;
  onMonitoringPeriodChange(period: DashboardMonitoringPeriod): void;
}

type MemberStatus = 'loading' | 'ready' | 'empty' | 'error' | 'invalid';

function isInvalidTeamResponse(error: unknown) {
  const candidate = error as { name?: unknown; code?: unknown } | null;
  return candidate?.name === 'TeamContractError' || candidate?.code === 'INVALID_API_RESPONSE';
}

const MonitoringMemberOption = memo(function MonitoringMemberOption({ member, peers, selected, onSelect }: { member: TeamMember; peers: readonly string[]; selected: boolean; onSelect: (membershipId: string) => void }) {
  const fullName = formatFullName(member.name);
  return <button type="button" role="option" aria-label={`${fullName}, ${member.roleLabel}, ${teamPhoneDisplay(member)}`} aria-selected={selected} onClick={() => onSelect(member.membershipId)} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 5.5rem' }} className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${selected ? 'border border-emerald-200 bg-emerald-50' : 'hover:bg-slate-50'}`}>
    <span className="flex min-w-0 items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-black text-slate-600">{getInitials(member.name)}</span>
      <span className="min-w-0"><span title={fullName} className="block break-words text-sm font-bold leading-5 text-slate-800">{formatShortName(member.name, peers)}</span><span className="block break-words text-xs text-slate-600 [overflow-wrap:anywhere]">{teamPhoneDisplay(member)}</span><span className="mt-0.5 block text-[11px] text-slate-500">{member.roleLabel} · {member.membershipStatusLabel}</span></span>
    </span>
    {selected && <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
  </button>;
});

function metricNumber(value: number) {
  return value.toLocaleString('pt-BR');
}

function metricAverage(value: number) {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function CardError({ error, onRetry }: { error: MonitoringErrorState | null; onRetry: () => void }) {
  if (!error) return null;
  return <p className="mt-3 text-xs text-rose-700" role="alert">Não foi possível atualizar este card. <button type="button" onClick={onRetry} className="font-bold underline">Tentar novamente</button></p>;
}

export function MonitoringPageHeader({ selectedMemberName, selectedMemberPhone, isCurrentUser = false, statusLabel, lastUsageAt, children, actions }: { selectedMemberName: string; selectedMemberPhone?: string | null; isCurrentUser?: boolean; statusLabel?: string; lastUsageAt?: string | null; children?: ReactNode; actions?: ReactNode }) {
  const lastUsageLabel = lastUsageAt
    ? new Date(lastUsageAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Ainda não disponível';
  return (
    <header className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
      <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">Colaborador em análise individual</p>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-col gap-4 xl:flex-row sm:items-center">
          <div className="min-w-0 flex-1" aria-label={isCurrentUser ? `Vendedor atual: ${selectedMemberName}` : `Selecionar colaborador. Selecionado: ${selectedMemberName}`}>
            {isCurrentUser ? <div className="flex min-h-11 w-fit max-w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-xs font-black text-white">{selectedMemberName.slice(0, 1).toLocaleUpperCase('pt-BR')}</span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1 text-sm font-bold text-slate-900"><span className="truncate">{selectedMemberName}</span><span className="shrink-0 text-xs font-semibold text-slate-500">· Você</span></span>
                <span className="block truncate text-[11px] font-medium text-slate-500">{selectedMemberPhone || 'Telefone não disponível'}</span>
              </span>
            </div> : children}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:pl-1">
            <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${statusLabel === 'Ativo' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${statusLabel === 'Ativo' ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />{statusLabel ?? 'Status indisponível'}</span>
            <div className="border-l border-slate-200 pl-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Último uso</p>
              <p className="text-xs font-semibold text-slate-600">{lastUsageLabel}</p>
            </div>
          </div>
        </div>
        {actions && <div className="flex w-full flex-wrap items-center justify-start gap-2 xl:w-auto xl:justify-end">{actions}</div>}
      </div>
    </header>
  );
}

export function ErrorPanel({ error, onRetry }: { error: MonitoringErrorState; onRetry: () => void }) {
  const message = error.kind === 'invalid'
    ? 'A resposta do Monitoramento é inválida.'
    : error.kind === 'seller-gone'
      ? 'Este vendedor não está mais disponível para Monitoramento.'
      : error.kind === 'organization-selection'
        ? 'Selecione uma organização para visualizar o Monitoramento.'
        : error.kind === 'forbidden'
          ? 'Você não tem acesso ao Monitoramento desta organização.'
          : 'Não foi possível carregar o Monitoramento.';
  return (
    <section className="flex min-h-[280px] w-full flex-col items-center justify-center rounded-3xl border border-rose-200 bg-white p-8 text-center">
      <AlertTriangle className="h-8 w-8 text-rose-500" aria-hidden="true" />
      <p className="mt-3 font-semibold text-slate-700">{message}</p>
      <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#00a83e] px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
        <RefreshCw className="h-4 w-4" aria-hidden="true" /> Tentar novamente
      </button>
    </section>
  );
}

export function EmptyPanel() {
  return (
    <section className="flex min-h-[280px] w-full flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 text-center">
      <Users className="h-9 w-9 text-slate-300" aria-hidden="true" />
      <h2 className="mt-3 text-lg font-bold text-slate-800">Nenhum membro disponível</h2>
      <p className="mt-1 max-w-md text-sm text-slate-500">A lista de equipe não retornou membros para exibir neste momento.</p>
    </section>
  );
}

function MonitoringSkeleton() {
  return (
    <div className="w-full space-y-6" aria-busy="true">
      <span className="sr-only" role="status">Carregando vendedores</span>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <section key={index} className="min-h-[150px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-hidden="true">
            <LoadingSkeleton className="h-4 w-28 rounded" />
            <LoadingSkeleton className="mt-6 h-10 w-24 rounded-lg" />
            <LoadingSkeleton className="mt-3 h-3 w-36 rounded" />
          </section>
        ))}
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-hidden="true">
        <LoadingSkeleton className="h-5 w-48 rounded" />
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <LoadingSkeleton key={index} className="h-20 rounded-xl" />)}
        </div>
      </section>
    </div>
  );
}

function PlansKpiCard({ data, period, dataPeriod = period, fetching, error, onRetry }: { data: DashboardMonitoring | null; period: DashboardMonitoringPeriod; dataPeriod?: DashboardMonitoringPeriod; fetching: boolean; error?: MonitoringErrorState | null; onRetry?(): void }) {
  return (
    <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="pt-2 text-sm font-bold text-slate-800">Quantidade de planos gerados</h2>
        <span className="rounded-xl bg-[#00a83e] p-2.5 text-white"><Target className="h-5 w-5" aria-hidden="true" /></span>
      </div>
      {data ? <div className={fetching ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={fetching}><p className="mt-5 text-5xl font-black tracking-tight text-slate-900">{metricNumber(data.activity.plansGenerated)}</p><p className="mt-2 text-sm font-medium text-slate-500">{monitoringPeriodCountLabel(data.activity.plansGenerated, dataPeriod)}</p>{!isSamePeriod(period, dataPeriod) && <p className="mt-1 text-xs text-slate-400" role="status">Atualizando para {monitoringPeriodLabel(period)}</p>}</div> : <div className="mt-5 h-20 animate-pulse rounded-xl bg-emerald-50" aria-label="Carregando planos" />}
      <CardError error={error ?? null} onRetry={onRetry ?? (() => {})} />
    </section>
  );
}

function isSamePeriod(left: DashboardMonitoringPeriod, right: DashboardMonitoringPeriod) {
  return typeof left === 'string' ? left === right : typeof right !== 'string' && left.from === right.from && left.to === right.to;
}

function ActivitySummary({ data, period, dataPeriod = period, fetching, error, onRetry }: { data: DashboardMonitoring | null; period: DashboardMonitoringPeriod; dataPeriod?: DashboardMonitoringPeriod; fetching: boolean; error?: MonitoringErrorState | null; onRetry?(): void }) {
  if (!data) return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-bold text-slate-900">Atividade no período</h2><div className="mt-5 h-28 animate-pulse rounded-xl bg-slate-100" aria-label="Carregando atividade" /><CardError error={error ?? null} onRetry={onRetry ?? (() => {})} /></section>;
  const metrics = [
    { label: 'Dias com atividade', value: `${metricNumber(data.activity.activeDays)} de ${metricNumber(data.activity.periodDays)} dias`, icon: CalendarDays, tone: 'blue' },
    { label: 'Média por dia', value: `${metricAverage(data.activity.averagePlansPerDay)} / dia`, icon: Users, tone: 'purple' },
    { label: 'Média por dia ativo', value: metricAverage(data.activity.averagePlansPerActiveDay), icon: CalendarDays, tone: 'amber' },
  ];

  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${fetching ? 'opacity-60' : ''}`} aria-busy={fetching}>
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="font-bold text-slate-900">Atividade no período</h2>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {metrics.map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2"><span className={`rounded-lg p-1.5 ${tone === 'blue' ? 'bg-blue-100 text-blue-700' : tone === 'purple' ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'}`}><Icon className="h-4 w-4" aria-hidden="true" /></span><span className="text-xs font-bold text-slate-600">{label}</span></div>
              <p className="mt-4 text-2xl font-black tracking-tight text-slate-900">{value}</p>
              {label === 'Média por dia' && <p className="mt-1 text-[11px] text-slate-500">Média de planos gerados por dia</p>}
              {label === 'Média por dia ativo' && <p className="mt-1 text-[11px] text-slate-500">Média considerando somente dias com atividade</p>}
            </div>
          ))}
      </div>
      {!isSamePeriod(period, dataPeriod) && <p className="mt-3 text-xs text-slate-400" role="status">Atualizando para {monitoringPeriodLabel(period)}</p>}
      <CardError error={error ?? null} onRetry={onRetry ?? (() => {})} />
    </section>
  );
}

type ObjectionFilter = 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW';

function ObjectionsMap({ data, period, dataPeriod = period, fetching, error, onRetry }: { data: DashboardMonitoring | null; period: DashboardMonitoringPeriod; dataPeriod?: DashboardMonitoringPeriod; fetching: boolean; error?: MonitoringErrorState | null; onRetry?(): void }) {
  const [filter, setFilter] = useState<ObjectionFilter>('ALL');
  const objections = data?.objections ?? [];
  const severitySummary = monitoringObjectionSummary(objections);
  const totalOccurrences = objections.reduce((total, item) => total + item.occurrences, 0);
  const filters = [
    { key: 'ALL' as const, label: 'Todas', count: totalOccurrences, style: 'border-slate-300 bg-slate-100 text-slate-700', selected: 'border-slate-400 bg-slate-200 text-slate-900' },
    { key: 'HIGH' as const, label: 'Alta', count: severitySummary.HIGH, style: 'border-rose-300 bg-rose-50 text-rose-800', selected: 'border-rose-600 bg-rose-600 text-white' },
    { key: 'MEDIUM' as const, label: 'Média', count: severitySummary.MEDIUM, style: 'border-amber-300 bg-amber-50 text-amber-800', selected: 'border-amber-500 bg-amber-500 text-white' },
    { key: 'LOW' as const, label: 'Baixa', count: severitySummary.LOW, style: 'border-blue-300 bg-blue-50 text-blue-800', selected: 'border-blue-600 bg-blue-600 text-white' },
  ];
  const visibleObjections = filter === 'ALL' ? objections : objections.filter((item) => item.severity === filter);

  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${fetching ? 'opacity-60' : ''}`} aria-busy={fetching}>
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3"><div className="flex items-center gap-2.5"><ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden="true" /><h2 className="font-bold text-slate-900">Mapa de objeções trazidas pelo colaborador</h2></div></div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar objeções por severidade">
          {filters.map((item) => <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${filter === item.key ? item.selected : item.style}`}>{item.key !== 'ALL' && <span className={`h-1.5 w-1.5 rounded-full ${filter === item.key ? 'bg-white' : item.key === 'HIGH' ? 'bg-rose-600' : item.key === 'MEDIUM' ? 'bg-amber-500' : 'bg-blue-600'}`} aria-hidden="true" />}{item.label} <span className="tabular-nums">{metricNumber(item.count)}</span></button>)}
        </div>
      </div>
      {!data ? <div className="mt-5 h-24 animate-pulse rounded-xl bg-slate-100" aria-label="Carregando objeções" /> : data.objections.length === 0 ? <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">Nenhuma objeção registrada neste período.</p> : visibleObjections.length === 0 ? <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">Nenhuma objeção nesta severidade.</p> : (
        <div className="mt-5 space-y-3">
          {visibleObjections.map((item) => {
            const percentage = totalOccurrences ? (item.occurrences / totalOccurrences) * 100 : 0;
            const severityStyle = item.severity === 'HIGH' ? 'border-rose-200 bg-rose-50 text-rose-700' : item.severity === 'MEDIUM' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-blue-200 bg-blue-50 text-blue-700';
            const severityLabel = item.severity === 'HIGH' ? 'Alta' : item.severity === 'MEDIUM' ? 'Média' : 'Baixa';
            const categoryTitle = item.categoryMetadata?.label ?? (item.category === null ? 'Sem categoria' : 'Categoria não identificada');
            const categoryDescription = item.categoryMetadata?.description;
            return <article key={`${item.category}-${item.severity}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="min-w-0"><h3 className="text-sm font-bold text-slate-900">{categoryTitle}</h3>{categoryDescription && <p className="mt-1 text-xs text-slate-600">{categoryDescription}</p>}</div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className={`w-fit rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${severityStyle}`}>Severidade {severityLabel}</span><p className="shrink-0 text-xs font-semibold text-slate-700">{metricNumber(item.occurrences)} ocorrências <span className="ml-1 font-bold text-emerald-700">({metricNumber(Math.round(percentage))}%)</span></p></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${categoryTitle}: ${Math.round(percentage)}% das ocorrências`} aria-valuenow={Math.round(percentage)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500" style={{ width: `${percentage}%` }} /></div>
            </article>;
          })}
        </div>
      )}
      {data && !isSamePeriod(period, dataPeriod) && <p className="mt-3 text-xs text-slate-400" role="status">Atualizando para {monitoringPeriodLabel(period)}</p>}
      <CardError error={error ?? null} onRetry={onRetry ?? (() => {})} />
    </section>
  );
}

export function MonitoringContent({ data }: { data: DashboardMonitoring }) {
  const period: DashboardMonitoringPeriod = '7d';
  return <div className="w-full space-y-5" aria-label="Métricas agregadas de Monitoramento">
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)]">
      <PlansKpiCard data={data} period={period} dataPeriod={period} fetching={false} />
      <ActivitySummary data={data} period={period} dataPeriod={period} fetching={false} />
    </div>
    <ObjectionsMap data={data} period={period} fetching={false} />
  </div>;
}

function useMonitoringSection(accessToken: string, organizationId: string, membershipId: string, section: 'plans' | 'activity' | 'objections', period: DashboardMonitoringPeriod, retry: number, invalidation: number) {
  const queryKey = dashboardKeys.monitoringSection(organizationId, membershipId, section, period);
  const key = JSON.stringify(queryKey);
  const cachedSnapshotData = dashboardDataCache.getSnapshot<DashboardMonitoring>(queryKey).data;
  const [entries, setEntries] = useState<Record<string, { data: DashboardMonitoring; period: DashboardMonitoringPeriod }>>(() => cachedSnapshotData ? { [key]: { data: cachedSnapshotData, period } } : {});
  const [fetchingKey, setFetchingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, MonitoringErrorState>>({});
  const previous = useRef<{ organizationId: string; membershipId: string; data: DashboardMonitoring; period: DashboardMonitoringPeriod } | null>(null);
  const cached = entries[key];
  const result = cached ?? (previous.current?.organizationId === organizationId && previous.current.membershipId === membershipId ? previous.current : null);
  const data = result?.data ?? null;
  const dataPeriod = result?.period ?? period;

  useEffect(() => {
    let cancelled = false;
    if (!membershipId) return () => { cancelled = true; };
    const needsFetch = dashboardDataCache.isStale(queryKey);
    setFetchingKey(needsFetch ? key : null);
    setErrors((current) => { const next = { ...current }; delete next[key]; return next; });
    void dashboardDataCache.fetch(queryKey, () => getDashboardMonitoring(accessToken, organizationId, membershipId, period), false,
      dashboardKeys.monitoringRequest(organizationId, membershipId, period)).then((result) => {
      if (cancelled) return;
      previous.current = { organizationId, membershipId, data: result, period };
      setEntries((current) => ({ ...current, [key]: { data: result, period } }));
    }).catch((cause: unknown) => {
      if (cancelled) return;
      setErrors((current) => ({ ...current, [key]: monitoringErrorState(cause) }));
    }).finally(() => { if (!cancelled) setFetchingKey((current) => current === key ? null : current); });
    return () => { cancelled = true; };
  }, [accessToken, organizationId, membershipId, section, key, period, retry, invalidation]);

  return { data, dataPeriod, fetching: fetchingKey === key, error: errors[key] ?? null };
}

export function Monitoring({ accessToken, organizationId, roles = ['OWNER'], currentMembershipId = '', currentUserName = 'Usuário', monitoringPeriod, onMonitoringPeriodChange }: MonitoringProps) {
  const isOwner = isOrganizationOwner(roles);
  const ownMember = teamMemberFromActiveMembership({ membershipId: currentMembershipId, name: currentUserName, roles });
  const cachedMembers = isOwner ? dashboardDataCache.getSnapshot<TeamMember[]>(dashboardKeys.monitoringMembers(organizationId)).data : [ownMember];
  const [monitoringMembers, setMonitoringMembers] = useState<TeamMember[]>(cachedMembers ?? []);
  const [memberStatus, setMemberStatus] = useState<MemberStatus>(cachedMembers?.length ? 'ready' : 'loading');
  const [memberError, setMemberError] = useState<MonitoringErrorState | null>(null);
  const [selectedMembershipId, setSelectedMembershipId] = useState<string | null>(cachedMembers?.[0]?.membershipId ?? null);
  const [membersReload, setMembersReload] = useState(0);
  const [monitoringRetry, setMonitoringRetry] = useState({ plans: 0, activity: 0, objections: 0 });
  const [monitoringInvalidation, setMonitoringInvalidation] = useState(0);
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRefreshSignal, setHistoryRefreshSignal] = useState(0);
  const memberPickerRef = useRef<HTMLDivElement>(null);
  const selectMember = useCallback((membershipId: string) => {
    setSelectedMembershipId(membershipId);
    setMemberPickerOpen(false);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeDashboardInvalidation((event, keys) => {
    if (event.organizationId !== organizationId) return;
    if (dashboardKeysInclude(keys, dashboardKeys.team(organizationId))
      || dashboardKeysInclude(keys, dashboardKeys.monitoringMembers(organizationId))) setMembersReload((value) => value + 1);
    if (dashboardKeysInclude(keys, dashboardKeys.monitoring(organizationId))) setMonitoringInvalidation((value) => value + 1);
    if (shouldRefreshConversationHistory(event, organizationId, historyOpen)) setHistoryRefreshSignal((value) => value + 1);
    });
    return () => { unsubscribe(); };
  }, [historyOpen, organizationId]);

  useEffect(() => dashboardDataCache.watch(dashboardKeys.monitoring(organizationId)), [organizationId]);

  useEffect(() => {
    let cancelled = false;
    if (monitoringMembers.length === 0) setMemberStatus('loading');
    setMemberError(null);
    const memberKey = dashboardKeys.monitoringMembers(organizationId);
    void loadMembersWithSelfFallback({ roles, own: { membershipId: currentMembershipId, name: currentUserName, roles } }, () =>
      dashboardDataCache.fetch(memberKey, () => loadAllTeamMembers((cursor) => getTeamMembers(accessToken, organizationId, { limit: 25, cursor })).then(sortMonitoringMembers)))
      .then(({ members, error }) => {
        if (cancelled) return;
        const sortedMembers = members;
        setMonitoringMembers(sortedMembers);
        setSelectedMembershipId((current) => sortedMembers.some((member) => member.membershipId === current)
          ? current
          : sortedMembers[0]?.membershipId ?? null);
        setMemberStatus(sortedMembers.length ? 'ready' : 'empty');
        setMemberError(error ? monitoringErrorState(error) : null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (monitoringMembers.length === 0) {
          setMonitoringMembers([]);
          setSelectedMembershipId(null);
          setMemberStatus(isInvalidTeamResponse(error) ? 'invalid' : 'error');
          setMemberError(isInvalidTeamResponse(error) ? { kind: 'invalid' } : monitoringErrorState(error));
        } else {
          setMemberStatus('ready');
          setMemberError(monitoringErrorState(error));
        }
      });
    return () => { cancelled = true; };
  }, [accessToken, currentMembershipId, currentUserName, organizationId, roles, membersReload]);

  const selectedMember = useMemo(
    () => monitoringMembers.find((member) => member.membershipId === selectedMembershipId) ?? null,
    [monitoringMembers, selectedMembershipId],
  );

  const plansQuery = useMonitoringSection(accessToken, organizationId, selectedMember?.membershipId ?? '', 'plans', monitoringPeriod, monitoringRetry.plans, monitoringInvalidation);
  const activityQuery = useMonitoringSection(accessToken, organizationId, selectedMember?.membershipId ?? '', 'activity', monitoringPeriod, monitoringRetry.activity, monitoringInvalidation);
  const objectionsQuery = useMonitoringSection(accessToken, organizationId, selectedMember?.membershipId ?? '', 'objections', monitoringPeriod, monitoringRetry.objections, monitoringInvalidation);
  const monitoringSeller = [plansQuery.data, activityQuery.data, objectionsQuery.data]
    .find((data) => data?.seller.id === selectedMember?.membershipId);

  const filteredMembers = useMemo(() => {
    const query = memberQuery.trim().toLocaleLowerCase('pt-BR');
    if (!query) return monitoringMembers;
    return monitoringMembers.filter((member) => member.name.toLocaleLowerCase('pt-BR').includes(query)
      || teamPhoneDisplay(member).toLocaleLowerCase('pt-BR').includes(query));
  }, [memberQuery, monitoringMembers]);

  useEffect(() => {
    if (!memberPickerOpen) return undefined;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (memberPickerRef.current && !memberPickerRef.current.contains(event.target as Node)) {
        setMemberPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [memberPickerOpen]);

  function retryMembers() {
    setMembersReload((value) => value + 1);
    setMonitoringRetry((value) => ({ plans: value.plans + 1, activity: value.activity + 1, objections: value.objections + 1 }));
  }

  if (memberStatus === 'loading') return <MonitoringSkeleton />;
  if (memberStatus === 'empty') return <EmptyPanel />;
  if (memberStatus === 'error' || memberStatus === 'invalid') return <ErrorPanel error={memberError ?? { kind: 'error' }} onRetry={retryMembers} />;
  if (!selectedMember) return <EmptyPanel />;

  const retrySection = (section: 'plans' | 'activity' | 'objections') => setMonitoringRetry((value) => ({ ...value, [section]: value[section] + 1 }));


  return (
    <div className="w-full space-y-5 sm:space-y-6">
      <MonitoringPageHeader selectedMemberName={selectedMember.name} selectedMemberPhone={monitoringSeller?.seller.phoneE164 ? formatPhoneE164(monitoringSeller.seller.phoneE164) ?? monitoringSeller.seller.phoneE164 : teamPhoneDisplay(selectedMember)} isCurrentUser={!isOwner} statusLabel={selectedMember.membershipStatusLabel} lastUsageAt={monitoringSeller?.seller.lastUsageAt ?? null} actions={<>
        <PeriodSelector value={monitoringPeriod} onChange={onMonitoringPeriodChange} accent="blue" ariaLabel="Período do Monitoramento" className="relative w-full max-w-[420px] xl:w-[320px]" />
        <button type="button" aria-haspopup="dialog" aria-controls="conversation-history-dialog" onClick={() => setHistoryOpen(true)} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:w-auto">
          <MessageSquareText className="h-4 w-4 text-emerald-300" aria-hidden="true" />Abrir histórico de conversas
        </button>
      </>}>
        {isOwner && <div className="w-full max-w-[420px]">
          <label htmlFor="monitoring-seller" className="sr-only">Colaborador selecionado</label>
          <div ref={memberPickerRef} className="relative">
              <button id="monitoring-seller" type="button" aria-haspopup="listbox" aria-expanded={memberPickerOpen} onClick={() => setMemberPickerOpen((open) => !open)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left outline-none transition hover:border-emerald-500 hover:bg-white focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-100">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-xs font-black text-white">{selectedMember.name.slice(0, 1).toLocaleUpperCase('pt-BR')}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">{selectedMember.name}</span>
                    <span className="block truncate text-[11px] font-medium text-slate-500">{teamPhoneDisplay(selectedMember)}</span>
                  </span>
                </span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${memberPickerOpen ? 'rotate-180 text-emerald-600' : ''}`} aria-hidden="true" />
              </button>
              {memberPickerOpen && (
                <div className={`absolute left-0 z-30 mt-2 ${monitoringMemberPickerLayout.width} flex max-h-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-md shadow-slate-900/10`} role="listbox" aria-label="Membros da equipe">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" aria-hidden="true" />
                    <input autoFocus value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Pesquisar por nome..." className="w-full rounded-xl border border-emerald-500 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none ring-2 ring-emerald-100 placeholder:text-slate-400" />
                  </div>
                  <div className="flex shrink-0 items-center justify-between px-2.5 pb-1.5 pt-3 text-[10px] font-bold uppercase tracking-wider text-slate-400"><span>Equipe</span><span>{filteredMembers.length} membros</span></div>
                  <div className={`min-h-0 flex-1 ${monitoringMemberPickerLayout.listHeight} space-y-1 ${monitoringMemberPickerLayout.listScroll} pr-0.5`}>
                    {filteredMembers.length ? filteredMembers.map((member) => <MonitoringMemberOption key={member.membershipId} member={member} peers={monitoringMembers.map((item) => item.name)} selected={member.membershipId === selectedMember.membershipId} onSelect={selectMember} />) : <p className="px-2.5 py-5 text-center text-xs text-slate-500">Nenhum membro encontrado.</p>}
                  </div>
                </div>
          )}
          </div>
        </div>}
      </MonitoringPageHeader>
      {memberError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Não foi possível carregar a lista completa da equipe. Os dados individuais continuam disponíveis.</p>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)]">
        <PlansKpiCard data={plansQuery.data} period={monitoringPeriod} dataPeriod={plansQuery.dataPeriod} fetching={plansQuery.fetching} error={plansQuery.error} onRetry={() => retrySection('plans')} />
        <ActivitySummary data={activityQuery.data} period={monitoringPeriod} dataPeriod={activityQuery.dataPeriod} fetching={activityQuery.fetching} error={activityQuery.error} onRetry={() => retrySection('activity')} />
      </div>
      <ObjectionsMap data={objectionsQuery.data} period={monitoringPeriod} dataPeriod={objectionsQuery.dataPeriod} fetching={objectionsQuery.fetching} error={objectionsQuery.error} onRetry={() => retrySection('objections')} />
      {historyOpen && <Suspense fallback={<div role="status" aria-label="Carregando histórico de conversas" className="fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center bg-slate-950/40 p-4"><div className="rounded-2xl bg-white px-5 py-4 text-sm font-semibold text-slate-700 shadow-xl">Carregando histórico de conversas…</div></div>}>
        <ConversationHistoryDialog
          key={`${organizationId}:${selectedMember.membershipId}`}
          accessToken={accessToken}
          organizationId={organizationId}
          membershipId={selectedMember.membershipId}
          member={selectedMember}
          refreshSignal={historyRefreshSignal}
          onClose={() => setHistoryOpen(false)}
        />
      </Suspense>}
    </div>
  );
}
