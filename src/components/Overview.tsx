import React from 'react';
import {
  Users,
  Clock,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Sparkles,
  FileText,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  type DashboardOverview,
  type DashboardOverviewSelection,
} from '../auth/api';
import { activeCollaboratorAvatarSummary, activeTeamPercentage, categoryPresentation, overviewErrorState, planPeriodComparison } from '../dashboard/overview';
import { LoadingSkeleton } from './LoadingSkeleton';
import { formatPhoneE164 } from '../dashboard/phone-format';
import { PeriodSelector } from './PeriodSelector';
import { formatFullName, formatShortName, getInitials } from '../dashboard/user-name';

interface OverviewProps {
  overview: DashboardOverview | null;
  individualPlans?: DashboardOverview | null;
  individualUsage?: DashboardOverview | null;
  role?: 'OWNER' | 'SELLER';
  membershipId?: string;
  overviewStatus: 'loading' | 'ready' | 'error';
  overviewError: ReturnType<typeof overviewErrorState> | null;
  plansPeriod: DashboardOverviewSelection;
  usagePeriod: DashboardOverviewSelection;
  onPlansPeriodChange: (selection: DashboardOverviewSelection) => void;
  onUsagePeriodChange: (selection: DashboardOverviewSelection) => void;
  onRetry: () => void;
  plansFetching?: boolean;
  usageFetching?: boolean;
  plansRefreshError?: boolean;
  usageRefreshError?: boolean;
}

export function Overview({
  overview,
  individualPlans,
  individualUsage,
  role = 'OWNER',
  membershipId = '',
  overviewStatus,
  overviewError,
  plansPeriod,
  usagePeriod,
  onPlansPeriodChange,
  onUsagePeriodChange,
  onRetry,
  plansFetching = false,
  usageFetching = false,
  plansRefreshError = false,
  usageRefreshError = false,
}: OverviewProps) {
  const daysIn = (selection: DashboardOverviewSelection) => typeof selection === 'string'
    ? Number(selection.replace('d', ''))
    : Math.max(1, Math.round((new Date(selection.to).getTime() - new Date(selection.from).getTime()) / (1000 * 60 * 60 * 24)) + 1);
  const usagePeriodDays = daysIn(usagePeriod);
  const plansPeriodDays = daysIn(plansPeriod);
  const activeMembers = (overview?.usage.members ?? []).filter((member) => member.plansGenerated > 0);
  const activeCollaborators = overview?.usage.activeCollaborators ?? 0;
  const avatarSummary = activeCollaboratorAvatarSummary(activeMembers, activeCollaborators);
  const totalCollaborators = overview?.usage.totalCollaborators ?? 0;
  const currentUsageData = {
    count: activeCollaborators,
    total: totalCollaborators,
    label: typeof usagePeriod === 'string' ? `${usagePeriod.replace('d', '')} dias` : `${usagePeriodDays} dias`,
    pct: activeTeamPercentage(overview?.usage.activeCollaborators ?? 0, totalCollaborators),
  };
  const generatedCount = overview?.plans.generatedCount ?? 0;
  const comparison = planPeriodComparison(generatedCount, overview?.plans.previousPeriodCount);
  const currentPlansData = {
    count: generatedCount,
    comparison,
    rate: `${(generatedCount / plansPeriodDays).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} gerados/dia`,
    label: typeof plansPeriod === 'string' ? `${plansPeriod.replace('d', '')} dias` : `${plansPeriodDays} dias`,
  };

  const capacity = overview?.capacity;
  const capacityRate = capacity && capacity.contractedSeats > 0
    ? Math.min(100, Math.round((capacity.occupiedSeats / capacity.contractedSeats) * 100))
    : 0;
  const remainingSlots = capacity?.availableSeats ?? 0;

  if (overviewStatus === 'loading' && !overview) {
    return (
      <div className="overview-skeleton w-full space-y-6" aria-busy="true">
        <span className="sr-only" role="status">Carregando dados da visão geral</span>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="min-h-[290px] overflow-hidden rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5 shadow-sm sm:p-8" aria-hidden="true">
            <div className="flex items-center justify-between"><LoadingSkeleton className="h-6 w-52 max-w-[65%] rounded-lg" /><LoadingSkeleton className="h-12 w-12 rounded-2xl" /></div>
            <LoadingSkeleton className="mt-8 h-16 w-48 rounded-xl" />
            <LoadingSkeleton className="mt-4 h-4 w-60 max-w-full rounded" />
            <div className="mt-9 border-t border-emerald-100 pt-5"><LoadingSkeleton className="h-4 w-3/4 rounded" /><LoadingSkeleton className="mt-4 h-3 w-full rounded-full" /></div>
          </section>
          <section className="min-h-[290px] rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8" aria-hidden="true">
            <div className="flex items-center justify-between"><LoadingSkeleton className="h-6 w-56 max-w-[70%] rounded-lg" /><LoadingSkeleton className="h-12 w-12 rounded-2xl" /></div>
            <LoadingSkeleton className="mt-8 h-16 w-40 rounded-xl" />
            <LoadingSkeleton className="mt-4 h-4 w-48 rounded" />
            <LoadingSkeleton className="mt-9 h-3 w-full rounded-full" />
          </section>
          <section className="min-h-[290px] rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8" aria-hidden="true">
            <div className="flex items-center justify-between"><LoadingSkeleton className="h-6 w-64 max-w-[75%] rounded-lg" /><LoadingSkeleton className="h-12 w-12 rounded-2xl" /></div>
            <LoadingSkeleton className="mt-6 h-10 w-full rounded-xl" />
            <div className="mt-7 flex items-center justify-between"><LoadingSkeleton className="h-16 w-36 rounded-xl" /><LoadingSkeleton className="h-8 w-28 rounded-lg" /></div>
            <LoadingSkeleton className="mt-7 h-4 w-2/3 rounded" />
          </section>
        </div>
      </div>
    );
  }

  if (!overview || (overviewStatus === 'error' && !plansFetching && !plansRefreshError && !usageFetching && !usageRefreshError)) {
    const message = overviewError?.kind === 'organization-selection'
      ? 'Selecione uma organização para visualizar a visão geral.'
      : overviewError?.kind === 'forbidden'
        ? 'Você não tem acesso à visão geral desta organização.'
        : overviewError?.kind === 'not-found'
          ? 'Visão geral não encontrada.'
          : 'Não foi possível carregar a visão geral.';
    return (
      <div className="w-full min-h-[290px] rounded-3xl border border-rose-200 bg-white p-8 flex flex-col items-center justify-center text-center">
        <p className="font-semibold text-slate-700">{message}</p>
        <button type="button" onClick={onRetry} className="mt-4 rounded-xl bg-[#00a83e] px-4 py-2 text-sm font-bold text-white">
          Tentar novamente
        </button>
      </div>
    );
  }

  // Animações
  if (role === 'SELLER' && overview) {
    const plansData = individualPlans === undefined ? overview : individualPlans;
    const usageData = individualUsage === undefined ? overview : individualUsage;
    const ownActivity = usageData?.usage.members.find((member) => member.membershipId === membershipId);
    return (
      <div className="w-full space-y-6" aria-label="Minha visão geral">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-5 shadow-sm sm:p-7">
            <h2 className="text-sm font-bold text-slate-600">Meus planos gerados</h2>
            {plansFetching && <p role="status" className="mt-1 text-xs text-slate-500">Atualizando este indicador…</p>}
            {plansRefreshError && <p role="status" className="mt-1 text-xs text-rose-700">Não foi possível atualizar este indicador. O último valor disponível continua visível.</p>}
            {plansData ? <p className="mt-4 text-5xl font-black tracking-tight text-slate-900">{plansData.plans.generatedCount.toLocaleString('pt-BR')}</p> : <p role="status" className="mt-4 text-sm text-slate-500">Este indicador não está disponível neste momento.</p>}
            <p className="mt-2 text-sm text-slate-500">Planos de argumentos no período selecionado.</p>
            <PeriodSelector value={plansPeriod} onChange={onPlansPeriodChange} accent="purple" ariaLabel="Período dos meus planos" className="mt-5" />
          </section>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-sm font-bold text-slate-600">Minha atividade</h2>
            {usageFetching && <p role="status" className="mt-1 text-xs text-slate-500">Atualizando este indicador…</p>}
            {usageRefreshError && <p role="status" className="mt-1 text-xs text-rose-700">Não foi possível atualizar este indicador. O último valor disponível continua visível.</p>}
            {usageData ? <p className="mt-4 text-5xl font-black tracking-tight text-slate-900">{(ownActivity?.plansGenerated ?? 0).toLocaleString('pt-BR')}</p> : <p role="status" className="mt-4 text-sm text-slate-500">Este indicador não está disponível neste momento.</p>}
            <p className="mt-2 text-sm text-slate-500">Planos gerados por você no período selecionado.</p>
            <PeriodSelector value={usagePeriod} onChange={onUsagePeriodChange} accent="blue" ariaLabel="Período da minha atividade" className="mt-5" />
          </section>
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-bold text-slate-900">Meus planos por categoria</h2>
          {plansData?.plans.byCategory.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">{plansData.plans.byCategory.map((item) => {
            const label = item.categoryMetadata?.label ?? (typeof item.category === 'string' ? item.category : item.category?.label ?? 'Sem categoria');
            return <li key={label} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm"><span className="truncate">{label}</span><span className="font-bold">{item.generatedCount.toLocaleString('pt-BR')}</span></li>;
          })}</ul> : plansData ? <p className="mt-2 text-sm text-slate-500">Nenhum plano registrado neste período.</p> : null}
        </section>
      </div>
    );
  }

  if (!capacity) return <div role="alert" className="rounded-2xl border border-rose-200 bg-white p-5 text-sm text-rose-800">A API não retornou os indicadores administrativos esperados para o Gestor.</div>;

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="w-full space-y-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ================= CARD 1: COLABORADORES ATIVOS (SUPER DESTAQUE / HERO CARD) ================= */}
        <motion.div
          variants={itemVariants}
          className="relative bg-gradient-to-br from-emerald-500/[0.08] via-white to-white rounded-3xl p-5 sm:p-8 border-2 border-emerald-500/50 shadow-sm transition-colors duration-200 flex flex-col justify-between group overflow-hidden cursor-default min-h-[290px]"
        >
          {/* Luz de destaque superior sutil */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-400/10 rounded-full blur-2xl pointer-events-none -mr-12 -mt-12 group-hover:bg-emerald-400/20 transition-all duration-500" />

          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <span className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight">Colaboradores ativos</span>
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#00a83e] px-3 py-1 text-xs font-extrabold text-white shadow-xs">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>PRINCIPAL</span>
                </span>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#00a83e] text-white shadow-md shadow-emerald-500/30 sm:h-12 sm:w-12">
                <Users className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-6 mb-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="shrink-0 text-5xl sm:text-7xl font-black text-slate-900 tracking-tight leading-none">
                  {capacity.activeCollaborators}
                </span>
                <span className="min-w-0 text-lg sm:text-xl text-slate-500 font-bold">
                  de <span className="text-slate-800 font-black">{capacity.contractedSeats}</span> vagas contratadas
                </span>
              </div>
            </div>
          </div>

          {/* Barra de Progresso da Capacidade Visual & Animada */}
          <div className="mt-8 pt-5 border-t border-emerald-500/20">
            <div className="mb-2.5 flex flex-col items-start gap-2 text-sm font-bold text-slate-700 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center text-[#00a83e] text-sm sm:text-base font-extrabold">
                <span className="relative flex h-2.5 w-2.5 mr-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00a83e] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00a83e]"></span>
                </span>
                {capacityRate}% da capacidade total
              </span>
              <span className="whitespace-nowrap text-sm text-slate-500 font-bold bg-slate-100 px-2.5 py-0.5 rounded-lg">
                {remainingSlots} vaga{remainingSlots === 1 ? '' : 's'} livre{remainingSlots === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mb-3 text-xs font-semibold text-slate-500">
              {capacity.occupiedSeats} ocupadas de {capacity.contractedSeats} contratadas
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden p-0.5">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${capacityRate}%` }}
                transition={{ duration: 1, ease: "easeOut" }}
                className="bg-gradient-to-r from-[#00a83e] to-emerald-400 h-full rounded-full"
              />
            </div>
          </div>
        </motion.div>

        {/* ================= CARD 3: PLANOS DE ARGUMENTOS GERADOS (COM FILTRO DE TEMPO) ================= */}
        <motion.div
          variants={itemVariants}
          aria-busy={plansFetching}
          className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200/80 shadow-sm relative transition-colors duration-200 flex flex-col justify-between group cursor-default min-h-[290px]"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 pr-1">
                <span className="text-lg sm:text-xl font-bold text-slate-800 leading-snug block">
                  Planos de argumentos gerados nos últimos{' '}
                  <span className="text-purple-600 font-black whitespace-nowrap">{currentPlansData.label}</span>
                </span>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 shadow-2xs sm:w-12 sm:h-12">
                <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </div>
            </div>
            {plansFetching && <span aria-hidden="true" className="pointer-events-none absolute left-8 right-8 top-2 h-1 rounded-full ceruti-skeleton bg-purple-100" />}
            {plansRefreshError && <p className="mt-2 text-xs text-rose-700" role="status">Não foi possível atualizar este card. Os dados anteriores continuam visíveis.</p>}

            <PeriodSelector value={plansPeriod} onChange={onPlansPeriodChange} accent="purple" ariaLabel="Período de planos" className="relative mt-5" />

            <div className="mt-6 mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <motion.span
                  key={typeof plansPeriod === 'string' ? plansPeriod : `${plansPeriod.from}-${plansPeriod.to}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 text-5xl sm:text-7xl font-black text-slate-900 tracking-tight leading-none"
                >
                  {currentPlansData.count}
                </motion.span>
                <span className="text-lg sm:text-xl text-slate-500 font-bold">planos gerados</span>
              </div>
              <span data-growth-direction={currentPlansData.comparison.direction} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-black shadow-2xs sm:text-sm ${currentPlansData.comparison.direction === 'increase'
                ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                : currentPlansData.comparison.direction === 'decrease'
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                {currentPlansData.comparison.direction === 'increase'
                  ? <ArrowUpRight className="mr-0.5 h-4 w-4" aria-hidden="true" />
                  : currentPlansData.comparison.direction === 'decrease'
                    ? <ArrowDownRight className="mr-0.5 h-4 w-4" aria-hidden="true" />
                    : <Minus className="mr-0.5 h-4 w-4" aria-hidden="true" />}
                {currentPlansData.comparison.label}
              </span>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between text-sm text-slate-500">
            <span className="font-semibold text-slate-600">Ritmo de geração</span>
            <span className="font-bold text-purple-700 bg-purple-50 px-3 py-1 rounded-lg border border-purple-100/80 text-xs sm:text-sm">{currentPlansData.rate}</span>
          </div>
        </motion.div>

        {/* ================= CARD 2: USARAM NO PERÍODO (COM FILTRO DE TEMPO & LISTAGEM ESCALÁVEL) ================= */}
        <motion.div
          variants={itemVariants}
          aria-busy={usageFetching}
          className="relative flex min-h-[340px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 pr-1">
                <span className="text-lg sm:text-xl font-bold text-slate-800 leading-snug block">
                  Usaram nos últimos{' '}
                  <span className="text-blue-600 font-black whitespace-nowrap">{currentUsageData.label}</span>
                </span>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            <PeriodSelector value={usagePeriod} onChange={onUsagePeriodChange} accent="blue" ariaLabel="Período de uso" className="relative mt-5" />

            <div className="mb-3 mt-5 flex flex-wrap items-center gap-3">
              <div className="flex min-w-0 items-baseline gap-2.5" aria-label={`${currentUsageData.count} colaboradores ativos`}>
                <motion.span
                  key={typeof usagePeriod === 'string' ? usagePeriod : `${usagePeriod.from}-${usagePeriod.to}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 text-5xl font-black leading-none tracking-tight text-slate-900 sm:text-6xl"
                >{currentUsageData.count}</motion.span>
                <span className="text-sm font-bold text-slate-600 sm:text-base">colaboradores ativos</span>
              </div>
            </div>
            {usageFetching && <span aria-hidden="true" className="pointer-events-none absolute left-8 right-8 top-2 h-1 rounded-full ceruti-skeleton bg-blue-100" />}
            {usageRefreshError && <p className="mb-2 text-xs text-rose-700" role="status">Não foi possível atualizar este card. Os dados anteriores continuam visíveis.</p>}

            <div className="mb-2 flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-[11px]">
              <span>Colaboradores com atividade</span>
              <span>{currentUsageData.count} de {currentUsageData.total}</span>
            </div>
            <div className="space-y-2 overflow-visible pr-1 lg:max-h-40 lg:overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#cbd5e1 transparent' }}>
              {activeMembers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-5 text-center text-xs font-medium text-slate-500">
                  Nenhum colaborador com planos gerados para exibir.
                </div>
              ) : activeMembers.map((member) => (
                <div key={member.membershipId} className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/40 px-2.5 py-2.5 sm:px-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-[10px] font-black text-white">{getInitials(member.name)}</span>
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span title={formatFullName(member.name)} aria-label={formatFullName(member.name)} className="truncate text-xs font-bold text-slate-800">{formatShortName(member.name, activeMembers.map((item) => item.name))}</span>
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-label="Ativo" title="Ativo" />
                      </div>
                      <span className="block truncate text-[10px] text-slate-500">{formatPhoneE164(member.phoneE164) ?? 'Telefone não informado'}</span>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-blue-100 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 sm:text-[11px]">
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    {member.plansGenerated} {member.plansGenerated === 1 ? 'plano gerado' : 'planos gerados'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex items-center text-sm font-bold text-blue-700">
              <span className="mr-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-black sm:text-sm">{currentUsageData.pct}%</span>
              <span className="text-xs font-bold text-slate-700 sm:text-sm">da equipe ativa</span>
            </div>
            <div className="flex shrink-0 items-center" aria-label={`${avatarSummary.visible.length} avatares de colaboradores ativos${avatarSummary.overflow ? ` e mais ${avatarSummary.overflow}` : ''}`}>
              <div className="flex -space-x-2">
                {avatarSummary.visible.map((avatar) => <span key={avatar.membershipId} className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-blue-100 text-[10px] font-black text-blue-700">{avatar.initial}</span>)}
              </div>
              {avatarSummary.overflow > 0 && <span className="ml-2 text-xs font-bold text-slate-500">+{avatarSummary.overflow}</span>}
            </div>
          </div>

        </motion.div>

        {/* ================= CARD 4: PRECISAM DE ATENÇÃO ================= */}
        <motion.div
          variants={itemVariants}
          className="relative flex min-h-[290px] flex-col justify-between rounded-2xl border border-rose-200 bg-white p-5 shadow-sm sm:p-7"
        >
          <div>
            <div className="mb-5 flex flex-col items-start gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-rose-200/80 bg-rose-50 text-rose-600 sm:h-12 sm:w-12">
                  <AlertTriangle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg sm:text-xl">Precisam de atenção</h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Colaboradores sem planos gerados nos últimos 7 dias</p>
                </div>
              </div>
              <div className="inline-flex max-w-full shrink-0 flex-wrap items-baseline gap-x-1.5 gap-y-1 self-start rounded-2xl border border-rose-200/90 bg-rose-50 px-3.5 py-2 sm:self-center">
                <span className="shrink-0 text-2xl font-black leading-none text-rose-700">{overview.attentionRequired.count}</span>
                <span className="min-w-0 text-xs font-bold leading-tight text-rose-800 sm:text-sm">
                  {overview.attentionRequired.count === 1 ? 'pessoa com alerta' : 'pessoas com alertas'}
                </span>
              </div>
            </div>

            {overview.attentionRequired.count === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-8 text-center">
                <p className="text-sm font-semibold text-emerald-800">Todos os colaboradores geraram pelo menos um plano nos últimos 7 dias.</p>
              </div>
            ) : (
              <div className="space-y-2 overflow-visible pr-1 lg:max-h-48 lg:overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#fecdd3 transparent' }}>
                {overview.attentionRequired.members.map((member) => (
                  <div key={`${member.membershipId}-${member.assignmentId}`} className="flex items-start gap-3 rounded-xl border border-rose-100 bg-rose-50/45 px-3 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-[10px] font-black text-rose-700">{getInitials(member.name)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                        <p title={formatFullName(member.name)} aria-label={formatFullName(member.name)} className="break-words text-sm font-bold text-slate-800">{formatShortName(member.name, overview.attentionRequired.members.map((item) => item.name))}</p>
                        <p className="break-words text-xs text-slate-500">{formatPhoneE164(member.phoneE164) ?? 'Telefone não informado'}</p>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-rose-700">Nenhum plano gerado nos últimos 7 dias</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {member.lastPlanGeneratedAt
                          ? `Último plano em ${new Date(member.lastPlanGeneratedAt).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}`
                          : 'Nenhum plano gerado até o momento'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-col items-start gap-2 border-t border-slate-100 pt-5 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-semibold text-slate-600">Pendências</span>
            <span className="max-w-full rounded-lg border border-rose-100 bg-rose-50 px-2.5 py-1 text-left text-xs font-black text-rose-700 sm:text-sm">
              {overview.attentionRequired.count > 0 ? `${overview.attentionRequired.count} pendências ativas` : 'Nenhuma pendência ativa'}
            </span>
          </div>
        </motion.div>
      </div>

    </motion.div>
  );
}
