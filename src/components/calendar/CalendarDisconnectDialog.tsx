import { LoaderCircle, Unplug } from 'lucide-react';
import type { CalendarConnectionDTO } from '../../calendar/api';
import { DashboardModal } from '../DashboardModal';

export function calendarProviderLabel(provider: CalendarConnectionDTO['provider']) {
  return provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook';
}

export function CalendarDisconnectDialog({ connection, busy, error, onClose, onConfirm }: {
  connection: CalendarConnectionDTO;
  busy: boolean;
  error: string | null;
  onClose(): void;
  onConfirm(): void;
}) {
  const providerName = calendarProviderLabel(connection.provider);
  const accountLabel = connection.accountEmail ?? 'Esta conta';

  return <DashboardModal dialogId="calendar-disconnect-dialog" titleId="calendar-disconnect-title" onClose={onClose}>
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-700">
          <Unplug className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="calendar-disconnect-title" className="text-lg font-bold text-slate-900">Desconectar {providerName}?</h2>
          <p className="mt-1 break-all text-sm font-medium text-slate-700">{accountLabel}</p>
        </div>
      </div>

      <div className="space-y-3 text-sm leading-6 text-slate-600">
        <p>Esta conta deixará de sincronizar compromissos com o Ceruti Dashboard.</p>
        <p>Os compromissos já sincronizados serão removidos do Dashboard. Eles continuarão na sua agenda do {providerName}.</p>
        <p>Você poderá conectar esta conta novamente quando quiser.</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-5 text-red-800">{error}</p>}

      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
        <button type="button" disabled={busy} onClick={onClose} className="min-h-10 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">Cancelar</button>
        <button type="button" disabled={busy} onClick={onConfirm} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
          {busy && <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {busy ? 'Desconectando...' : 'Desconectar'}
        </button>
      </div>
    </div>
  </DashboardModal>;
}
