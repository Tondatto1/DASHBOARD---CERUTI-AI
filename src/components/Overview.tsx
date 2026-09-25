import React, { useState, useRef, useEffect } from 'react';
import {
  Users,
  Clock,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  Sparkles,
  Calendar,
  X,
  CalendarRange,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  type DashboardOverview,
  type DashboardOverviewPeriod,
  type DashboardOverviewSelection,
} from '../auth/api';
import { categoryPresentation, overviewErrorState } from '../dashboard/overview';
import { LoadingSkeleton } from './LoadingSkeleton';

function formatDateDaysAgo(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

interface OverviewProps {
  overview: DashboardOverview | null;
  overviewStatus: 'loading' | 'ready' | 'error';
  overviewError: ReturnType<typeof overviewErrorState> | null;
  period: DashboardOverviewSelection;
  onPeriodChange: (selection: DashboardOverviewSelection) => void;
  onRetry: () => void;
}

export function Overview({
  overview,
  overviewStatus,
  overviewError,
  period,
  onPeriodChange,
  onRetry,
}: OverviewProps) {
  // Filtro de tempo para o Card 2: Usaram no período
  const [isUsageDatePickerOpen, setIsUsageDatePickerOpen] = useState<boolean>(false);
  const usageDatePickerRef = useRef<HTMLDivElement>(null);
  const [usageStartDate, setUsageStartDate] = useState<string>(() => formatDateDaysAgo(6));
  const [usageEndDate, setUsageEndDate] = useState<string>(() => formatDateDaysAgo(0));

  // Filtro de tempo para o Card 3: Planos de argumentos gerados
  const [isDatePickerOpen, setIsDatePickerOpen] = useState<boolean>(false);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const [startDate, setStartDate] = useState<string>(() => formatDateDaysAgo(6));
  const [endDate, setEndDate] = useState<string>(() => formatDateDaysAgo(0));

  const selectPeriod = (nextPeriod: DashboardOverviewPeriod) => {
    onPeriodChange(nextPeriod);
    setIsUsageDatePickerOpen(false);
    setIsDatePickerOpen(false);
  };

  // Fechar popover ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (usageDatePickerRef.current && !usageDatePickerRef.current.contains(event.target as Node)) {
        setIsUsageDatePickerOpen(false);
      }
      if (datePickerRef.current && !datePickerRef.current.contains(event.target as Node)) {
        setIsDatePickerOpen(false);
      }
    }
    if (isUsageDatePickerOpen || isDatePickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isUsageDatePickerOpen, isDatePickerOpen]);

  // Aplicar intervalo de datas selecionado para Uso
  const applyUsageDateRange = () => {
    const start = new Date(usageStartDate);
    const end = new Date(usageEndDate);
    if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end >= start) {
      onPeriodChange({ from: usageStartDate, to: usageEndDate });
      setIsUsageDatePickerOpen(false);
    }
  };

  // Aplicar intervalo de datas selecionado para Planos
  const applyDateRange = () => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end >= start) {
      onPeriodChange({ from: startDate, to: endDate });
      setIsDatePickerOpen(false);
    }
  };

  const periodDays = typeof period === 'string'
    ? Number(period.replace('d', ''))
    : Math.max(1, Math.round((new Date(period.to).getTime() - new Date(period.from).getTime()) / (1000 * 60 * 60 * 24)));
  const totalSalespeople = overview?.capacity.activeCollaborators ?? 0;
  const currentUsageData = {
    count: overview?.usage.activeCollaborators ?? 0,
    label: typeof period === 'string' ? `${period.replace('d', '')} dias` : `${periodDays} dias`,
    pct: totalSalespeople > 0 ? Math.round(((overview?.usage.activeCollaborators ?? 0) / totalSalespeople) * 100) : 0,
  };
  const previousPeriodCount = overview?.plans.previousPeriodCount ?? 0;
  const generatedCount = overview?.plans.generatedCount ?? 0;
  const growth = previousPeriodCount > 0
    ? `${generatedCount >= previousPeriodCount ? '+' : ''}${Math.round(((generatedCount - previousPeriodCount) / previousPeriodCount) * 100)}%`
    : 'Sem comparação';
  const currentPlansData = {
    count: generatedCount,
    growth,
    rate: `${Math.round(generatedCount / periodDays)} gerados/dia`,
    label: typeof period === 'string' ? `${period.replace('d', '')} dias` : `${periodDays} dias`,
  };

  const capacity = overview?.capacity;
  const capacityRate = capacity && capacity.contractedSeats > 0
    ? Math.min(100, Math.round((capacity.occupiedSeats / capacity.contractedSeats) * 100))
    : 0;
  const remainingSlots = capacity?.availableSeats ?? 0;

  if (overviewStatus === 'loading') {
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

  if (overviewStatus === 'error' || !overview) {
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
      transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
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
          className="relative bg-gradient-to-br from-emerald-500/[0.08] via-white to-white rounded-3xl p-5 sm:p-8 border-2 border-emerald-500/50 shadow-sm hover:shadow-xl hover:scale-[1.01] hover:z-10 hover:border-emerald-500 transition-all duration-300 flex flex-col justify-between group overflow-hidden cursor-default min-h-[290px]"
        >
          {/* Luz de destaque superior sutil */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-400/10 rounded-full blur-2xl pointer-events-none -mr-12 -mt-12 group-hover:bg-emerald-400/20 transition-all duration-500" />
          
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <span className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight">Colaboradores ativos</span>
                <span className="inline-flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-extrabold bg-[#00a83e] text-white shadow-xs">
                  <Sparkles className="w-3 h-3" />
                  <span>PRINCIPAL</span>
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#00a83e] text-white flex items-center justify-center shadow-md shadow-emerald-500/30 group-hover:scale-105 transition-transform duration-300">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className="mt-6 mb-2">
              <div className="flex items-baseline">
                <span className="text-5xl sm:text-7xl font-black text-slate-900 tracking-tight leading-none">
                  {capacity.activeCollaborators}
                </span>
                <span className="text-lg sm:text-xl text-slate-500 font-bold ml-3.5">
                  de <span className="text-slate-800 font-black">{capacity.contractedSeats}</span> vagas contratadas
                </span>
              </div>
            </div>
          </div>

          {/* Barra de Progresso da Capacidade Visual & Animada */}
          <div className="mt-8 pt-5 border-t border-emerald-500/20">
            <div className="flex items-center justify-between text-sm font-bold text-slate-700 mb-2.5">
              <span className="flex items-center text-[#00a83e] text-sm sm:text-base font-extrabold">
                <span className="relative flex h-2.5 w-2.5 mr-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00a83e] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00a83e]"></span>
                </span>
                {capacityRate}% da capacidade total
              </span>
              <span className="text-sm text-slate-500 font-bold bg-slate-100 px-2.5 py-0.5 rounded-lg">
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
          className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200/80 shadow-sm hover:shadow-xl hover:scale-[1.01] relative hover:z-10 transition-all duration-300 flex flex-col justify-between group cursor-default min-h-[290px]"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 pr-1">
                <span className="text-lg sm:text-xl font-bold text-slate-800 leading-snug block">
                  Planos de argumentos gerados nos últimos{' '}
                  <span className="text-purple-600 font-black whitespace-nowrap">{currentPlansData.label}</span>
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300 shadow-2xs">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>

            {/* Seletor / Filtro pré-configurado por tempo (7 dias / 15 dias / 30 dias) + Ícone de Calendário */}
            <div className="relative mt-5" ref={datePickerRef}>
              <div className="flex items-center bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/60 text-xs sm:text-sm">
                {(['7d', '15d', '30d'] as const).map((periodOption) => (
                  <button
                    key={periodOption}
                    type="button"
                    onClick={() => selectPeriod(periodOption)}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all text-center ${
                      period === periodOption
                        ? 'bg-white text-purple-700 shadow-xs scale-100 font-extrabold border border-purple-100/60'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {periodOption.replace('d', '')} dias
                  </button>
                ))}

                {/* Botão com ícone de calendário para escolha de janela personalizada */}
                <button
                  type="button"
                  onClick={() => setIsDatePickerOpen(!isDatePickerOpen)}
                  title="Escolher janela de tempo personalizada no calendário"
                  className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                    typeof period !== 'string' || isDatePickerOpen
                      ? 'bg-purple-600 text-white shadow-xs font-extrabold'
                      : 'text-slate-600 hover:text-purple-700 hover:bg-white/80'
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  {typeof period !== 'string' && (
                    <span className="text-xs hidden sm:inline">{periodDays}d</span>
                  )}
                </button>
              </div>

              {/* Popover elegante para escolha da janela de tempo */}
              {isDatePickerOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 z-30 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
                    <div className="flex items-center space-x-1.5 text-slate-800 font-bold">
                      <CalendarRange className="w-4 h-4 text-purple-600" />
                      <span>Janela de tempo personalizada</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsDatePickerOpen(false)}
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Selecionar intervalo de datas */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Ou selecione o período
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">De</label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Até</label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={applyDateRange}
                      className="w-full mt-2 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm transition-all"
                    >
                      Aplicar período
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 mb-2 flex items-baseline justify-between">
              <div className="flex items-baseline">
                <motion.span
                  key={typeof period === 'string' ? period : `${period.from}-${period.to}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-5xl sm:text-7xl font-black text-slate-900 tracking-tight leading-none"
                >
                  {currentPlansData.count}
                </motion.span>
                <span className="text-lg sm:text-xl text-slate-500 font-bold ml-3.5">planos gerados</span>
              </div>
              <span className="inline-flex items-center text-xs sm:text-sm font-black text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200/80 shadow-2xs">
                <ArrowUpRight className="w-4 h-4 mr-0.5" />
                {currentPlansData.growth}
              </span>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between text-sm text-slate-500">
            <span className="font-semibold text-slate-600">Ritmo de geração</span>
            <span className="font-bold text-purple-700 bg-purple-50 px-3 py-1 rounded-lg border border-purple-100/80 text-xs sm:text-sm">{currentPlansData.rate}</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
            {categoryPresentation(overview.plans.primaryCategory).kind === 'value' ? (
              <>
                <span className="font-semibold text-slate-600">Categoria principal: </span>
                <span className="font-bold text-purple-700">{overview.plans.primaryCategory}</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {overview.plans.byCategory
                    .filter(({ category }) => category.trim() && category.toLowerCase() !== 'null')
                    .map(({ category, generatedCount }) => (
                    <span key={category} className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-600">
                      {category}: {generatedCount}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <span className="font-semibold text-slate-500">Nenhuma categoria registrada</span>
            )}
          </div>
        </motion.div>

        {/* ================= CARD 2: USARAM NO PERÍODO (COM FILTRO DE TEMPO & LISTAGEM ESCALÁVEL) ================= */}
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200/80 shadow-sm hover:shadow-xl hover:scale-[1.01] relative hover:z-10 transition-all duration-300 flex flex-col justify-between group cursor-default min-h-[340px]"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 pr-1">
                <span className="text-lg sm:text-xl font-bold text-slate-800 leading-snug block">
                  Usaram nos últimos{' '}
                  <span className="text-blue-600 font-black whitespace-nowrap">{currentUsageData.label}</span>
                </span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300 shadow-2xs">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            {/* Seletor / Filtro pré-configurado por tempo (7 dias / 15 dias / 30 dias) + Ícone de Calendário */}
            <div className="relative mt-5" ref={usageDatePickerRef}>
              <div className="flex items-center bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/60 text-xs sm:text-sm">
                {(['7d', '15d', '30d'] as const).map((periodOption) => (
                  <button
                    key={periodOption}
                    type="button"
                    onClick={() => selectPeriod(periodOption)}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all text-center ${
                      period === periodOption
                        ? 'bg-white text-blue-700 shadow-xs scale-100 font-extrabold border border-blue-100/60'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {periodOption.replace('d', '')} dias
                  </button>
                ))}

                {/* Botão com ícone de calendário para escolha de janela personalizada */}
                <button
                  type="button"
                  onClick={() => setIsUsageDatePickerOpen(!isUsageDatePickerOpen)}
                  title="Escolher janela de tempo personalizada no calendário"
                  className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                    typeof period !== 'string' || isUsageDatePickerOpen
                      ? 'bg-blue-600 text-white shadow-xs font-extrabold'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-white/80'
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  {typeof period !== 'string' && (
                    <span className="text-xs hidden sm:inline">{periodDays}d</span>
                  )}
                </button>
              </div>

              {/* Popover elegante para escolha da janela de tempo */}
              {isUsageDatePickerOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 z-30 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
                    <div className="flex items-center space-x-1.5 text-slate-800 font-bold">
                      <CalendarRange className="w-4 h-4 text-blue-600" />
                      <span>Janela de tempo personalizada</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsUsageDatePickerOpen(false)}
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Selecionar intervalo de datas */}
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Ou selecione o período
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">De</label>
                        <input
                          type="date"
                          value={usageStartDate}
                          onChange={(e) => setUsageStartDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Até</label>
                        <input
                          type="date"
                          value={usageEndDate}
                          onChange={(e) => setUsageEndDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={applyUsageDateRange}
                      className="w-full mt-2 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-all"
                    >
                      Aplicar período
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Contador Principal + Percentual */}
            <div className="mt-5 mb-4 flex items-baseline justify-between">
              <div className="flex items-baseline">
                <motion.span
                  key={typeof period === 'string' ? period : `${period.from}-${period.to}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-5xl sm:text-6xl font-black text-slate-900 tracking-tight leading-none"
                >
                  {currentUsageData.count}
                </motion.span>
                <span className="text-base sm:text-lg text-slate-500 font-bold ml-3">colaboradores ativos</span>
              </div>
              
              <span className="inline-flex items-center text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1.5 rounded-xl border border-blue-200/80">
                Total agregado pela API
              </span>
            </div>

            {/* A API C1 retorna somente o agregado, sem dados pessoais ou mensagens. */}
            <div className="space-y-2 mt-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                <span>Atividade da organização</span>
                <span className="font-semibold text-slate-400">{currentUsageData.count} ativos</span>
              </div>
              <div className="text-center py-5 px-3 bg-slate-50 border border-slate-200/60 rounded-2xl text-xs text-slate-500 font-medium">
                {currentUsageData.count > 0
                  ? 'A API retorna somente o total agregado de atividade nesta visão.'
                  : 'Nenhum colaborador registrou atividade neste período.'}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center text-sm font-bold text-blue-700">
              <span className="px-3 py-1 rounded-xl bg-blue-50 border border-blue-200/80 mr-2.5 font-black text-xs sm:text-sm">
                {currentUsageData.pct}%
              </span>
              <span className="text-slate-700 font-bold">da equipe ativa</span>
            </div>

            <span className="text-xs font-bold text-slate-500">Sem dados pessoais nesta visão</span>
          </div>
        </motion.div>

        {/* ================= CARD 4: PRECISAM DE ATENÇÃO ================= */}
        <motion.div
          variants={itemVariants}
          className="bg-white rounded-3xl border border-slate-200/90 shadow-sm hover:scale-[1.01] hover:shadow-xl relative hover:z-10 transition-all duration-300 p-5 sm:p-8 flex flex-col justify-between cursor-default min-h-[290px]"
        >
          <div>
            <div className="flex items-center justify-between gap-3 mb-5 border-b border-slate-100 pb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200/80 text-red-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <AlertTriangle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg sm:text-xl">Precisam de atenção</h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Alertas agregados retornados pela API</p>
                </div>
              </div>
              <div className="flex items-center self-start sm:self-center bg-red-50 border border-red-200/90 rounded-2xl px-3.5 py-2 shadow-2xs">
                <span className="text-2xl font-black text-red-700 leading-none">{overview.attentionRequired.length}</span>
                <span className="text-xs sm:text-sm font-bold text-red-800 ml-2">
                  {overview.attentionRequired.length === 1 ? 'alerta' : 'alertas'}
                </span>
              </div>
            </div>

            <div className="text-center py-8 px-4 bg-slate-50 border border-slate-200/60 rounded-2xl">
              {overview.attentionRequired.length > 0 ? (
                <>
                  <p className="text-base font-bold text-slate-800">Há alertas que precisam de atenção.</p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">A API retornou apenas o total agregado nesta visão.</p>
                </>
              ) : (
                <>
                  <p className="text-base font-bold text-slate-800">Sem dados de alertas</p>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Não há alertas retornados para este período.</p>
                </>
              )}
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between text-sm text-slate-500">
            <span className="font-semibold text-slate-600">Status operacional</span>
            <span className="font-black text-xs sm:text-sm px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200/80">
              {overview.attentionRequired.length > 0 ? `${overview.attentionRequired.length} alerta(s)` : 'Sem dados de alertas'}
            </span>
          </div>
        </motion.div>
      </div>

    </motion.div>
  );
}

