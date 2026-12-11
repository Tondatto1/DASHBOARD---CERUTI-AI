import { ArrowLeft, ArrowRight } from 'lucide-react';

export function CalendarPeriodNavigation({
  label, onPrevious, onNext, onToday, disabled = false, todayDisabled = false,
}: {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  disabled?: boolean;
  todayDisabled?: boolean;
}) {
  return (
    <nav aria-label="Navegação do período" className="flex min-w-0 w-full items-center gap-1 sm:w-auto">
      <button type="button" aria-label="Período anterior" disabled={disabled} onClick={onPrevious} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-40">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span aria-live="polite" className="min-w-0 flex-1 px-1 text-center text-sm font-semibold leading-5 text-slate-900 sm:text-base">{label}</span>
      <button type="button" aria-label="Próximo período" disabled={disabled} onClick={onNext} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-40">
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" onClick={onToday} disabled={todayDisabled} className="ml-1 inline-flex min-h-9 shrink-0 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-default disabled:opacity-50">Hoje</button>
    </nav>
  );
}
