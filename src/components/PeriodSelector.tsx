import { useEffect, useRef, useState } from 'react';
import { Calendar, CalendarRange, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

import type { DashboardOverviewPeriod, DashboardOverviewSelection } from '../auth/api';

type PeriodSelectorAccent = 'purple' | 'blue' | 'emerald';

interface PeriodSelectorProps {
  value: DashboardOverviewSelection;
  onChange(selection: DashboardOverviewSelection): void;
  accent: PeriodSelectorAccent;
  ariaLabel: string;
  className?: string;
  nowrapPresets?: boolean;
}

function formatDateDaysAgo(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodDays(value: DashboardOverviewSelection) {
  if (typeof value === 'string') return Number(value.replace('d', ''));
  return Math.max(1, Math.round((new Date(value.to).getTime() - new Date(value.from).getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export function PeriodSelector({ value, onChange, accent, ariaLabel, className = 'relative mt-5', nowrapPresets = false }: PeriodSelectorProps) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const [startDate, setStartDate] = useState(() => typeof value === 'string' ? formatDateDaysAgo(6) : value.from);
  const [endDate, setEndDate] = useState(() => typeof value === 'string' ? formatDateDaysAgo(0) : value.to);
  const containerRef = useRef<HTMLDivElement>(null);
  const isCustom = typeof value !== 'string';
  const customDays = periodDays(value);
  const activePresetClass = accent === 'purple'
    ? 'bg-white text-purple-700 shadow-xs scale-100 font-extrabold border border-purple-100/60'
    : accent === 'blue'
      ? 'bg-white text-blue-700 shadow-xs scale-100 font-extrabold border border-blue-100/60'
      : 'bg-white text-emerald-800 shadow-xs scale-100 font-extrabold border border-emerald-100/70';
  const activeCalendarClass = accent === 'purple' ? 'bg-purple-600' : accent === 'blue' ? 'bg-blue-600' : 'bg-emerald-700';
  const idleCalendarClass = accent === 'purple'
    ? 'hover:text-purple-700'
    : accent === 'blue' ? 'hover:text-blue-700' : 'hover:text-emerald-800';
  const calendarHeadingClass = accent === 'purple' ? 'text-purple-600' : accent === 'blue' ? 'text-blue-600' : 'text-emerald-700';
  const dateFocusClass = accent === 'purple' ? 'focus:ring-purple-500' : accent === 'blue' ? 'focus:ring-blue-500' : 'focus:ring-emerald-600';
  const applyButtonClass = accent === 'purple'
    ? 'bg-purple-600 hover:bg-purple-700'
    : accent === 'blue' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-700 hover:bg-emerald-800';

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open]);

  const selectPreset = (period: DashboardOverviewPeriod) => {
    onChange(period);
    setOpen(false);
  };

  const applyCustomRange = () => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end >= start) {
      onChange({ from: startDate, to: endDate });
      setOpen(false);
    }
  };

  return <div ref={containerRef} className={className} role="group" aria-label={ariaLabel} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
    <div className="flex items-center bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/60 text-xs sm:text-sm">
      {(['7d', '15d', '30d'] as const).map((periodOption) => (
        <button
          key={periodOption}
          type="button"
          aria-pressed={value === periodOption}
          onClick={() => selectPreset(periodOption)}
          className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-1 py-2 text-xs font-bold text-center transition-all sm:px-3 sm:text-sm ${nowrapPresets ? 'whitespace-nowrap' : ''} ${value === periodOption ? activePresetClass : 'text-slate-500 hover:text-slate-800'}`}
        >
          {periodOption.replace('d', '')} dias
        </button>
      ))}
      <button
        type="button"
        aria-label="Escolher janela de tempo personalizada no calendário"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        title="Escolher janela de tempo personalizada no calendário"
        className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-xs font-bold transition-all sm:px-3 sm:text-sm ${isCustom || open ? `${activeCalendarClass} text-white shadow-xs font-extrabold` : `text-slate-600 ${idleCalendarClass} hover:bg-white/80`}`}
      >
        <Calendar className="w-4 h-4" />
        {isCustom && <span className="text-xs hidden sm:inline">{customDays}d</span>}
      </button>
    </div>

    <AnimatePresence initial={false}>
    {open && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -4, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -3, scale: 0.99 }} transition={{ duration: reduceMotion ? 0 : 0.17, ease: 'easeOut' }} style={{ transformOrigin: 'top center' }} className="absolute top-full left-0 right-0 mt-2 z-30 bg-white rounded-2xl shadow-xl border border-slate-200 p-4 text-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
        <div className="flex items-center space-x-1.5 text-slate-800 font-bold">
          <CalendarRange className={`w-4 h-4 ${calendarHeadingClass}`} />
          <span>Janela de tempo personalizada</span>
        </div>
        <button type="button" aria-label="Fechar calendário" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-2 border-t border-slate-100 pt-3">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Ou selecione o período</span>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">De</label>
            <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={`w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 ${dateFocusClass} focus:outline-none`} />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Até</label>
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={`w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:ring-1 ${dateFocusClass} focus:outline-none`} />
          </div>
        </div>
        <button type="button" onClick={applyCustomRange} className={`w-full mt-2 py-2 rounded-lg ${applyButtonClass} text-white font-bold text-xs shadow-sm transition-all`}>
          Aplicar período
        </button>
      </div>
    </motion.div>}
    </AnimatePresence>
  </div>;
}
