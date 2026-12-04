import { memo } from 'react';

export const CalendarSummaryCards = memo(function CalendarSummaryCards({ connected, pending, total }: { connected: number; pending: number; total: number }) {
  const progress = total > 0 ? Math.round((connected / total) * 100) : 0;
  return (
    <section aria-label="Indicadores de calendário" className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <article className="flex min-w-0 items-center gap-4 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-600">Colaboradores conectados</p>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <p className="text-lg font-semibold tracking-tight text-slate-900">{connected}<span className="ml-1 text-xs font-medium text-slate-400">/ {total}</span></p>
              <span className="text-[11px] tabular-nums text-slate-500">{progress}%</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Percentual de colaboradores com calendário conectado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <div className="h-full rounded-full bg-[#00a83e]" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </article>
        <article className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div><p className="text-xs font-medium text-slate-600">Sem calendário conectado</p><p className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900">{pending}</p></div>
        </article>
        <article className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div><p className="text-xs font-medium text-slate-600">Colaboradores ativos</p><p className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900">{total}</p></div>
        </article>
      </div>
    </section>
  );
});
