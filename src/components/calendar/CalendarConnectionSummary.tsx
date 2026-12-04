import { memo } from 'react';
import { AlertCircle, CalendarDays, Clock3, LoaderCircle } from 'lucide-react';
import type { CalendarConnectionDTO, CalendarProvider } from '../../calendar/api';

function providerName(provider: CalendarProvider) {
  return provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook';
}

function lastSuccessfulSync(value: string | null) {
  if (!value) return 'Sem sincronização concluída';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Sem sincronização concluída';
  const today = new Date();
  const sameDay = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
  const formatted = new Intl.DateTimeFormat('pt-BR', sameDay
    ? { timeStyle: 'short' }
    : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
  return `Última sincronização bem-sucedida ${sameDay ? 'às' : 'em'} ${formatted}`;
}

export const CalendarConnectionSummary = memo(function CalendarConnectionSummary({ connections, own, updatingProvider = null }: {
  connections: CalendarConnectionDTO[];
  own: boolean;
  updatingProvider?: CalendarProvider | null;
}) {
  if (connections.length === 0) {
    return <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-3 py-2.5">
      <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium leading-5 text-slate-700">Nenhum calendário conectado</span>
        <span className="block break-words text-xs leading-4 text-slate-500">
          {own ? 'Conecte uma conta para compartilhar compromissos.' : 'Este colaborador ainda não compartilhou uma agenda.'}
        </span>
      </span>
    </div>;
  }

  return <div role="group" aria-label="Conexões de calendário" className="flex min-w-0 max-w-full flex-wrap items-stretch gap-2">
    {connections.map((connection) => {
      const reauthorizationRequired = connection.status === 'REAUTH_REQUIRED' || connection.syncStatus === 'REAUTH_REQUIRED';
      const connected = connection.status === 'CONNECTED' && !reauthorizationRequired;
      const updating = updatingProvider === connection.provider;
      const failed = connection.syncStatus === 'FAILED';

      return <div key={`${connection.provider}:${connection.connectedAt}`} className="flex min-w-0 max-w-full flex-col justify-center gap-1 rounded-xl border border-slate-200/90 bg-white px-3 py-2 shadow-sm shadow-slate-900/[0.02]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="break-words text-[13px] font-semibold leading-5 text-slate-800">{providerName(connection.provider)}</span>
          <span aria-label={`${providerName(connection.provider)}: ${reauthorizationRequired ? 'Reconexão necessária' : connected ? 'Conectado' : 'Desconectado'}`}
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${reauthorizationRequired ? 'bg-amber-50 text-amber-800' : connected ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${reauthorizationRequired ? 'bg-amber-500' : connected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {reauthorizationRequired ? 'Reconexão necessária' : connected ? 'Conectado' : 'Desconectado'}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-4 text-slate-500">
          {updating
            ? <span className="inline-flex items-center gap-1.5" role="status" aria-live="polite">
              <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />Atualizando...
            </span>
            : failed && <span className="inline-flex items-center gap-1.5 text-amber-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Última tentativa não concluída
            </span>}
          <span className="inline-flex min-w-0 items-center gap-1.5 break-words">
            <Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />{lastSuccessfulSync(connection.lastSuccessfulSyncAt)}
          </span>
        </div>
      </div>;
    })}
  </div>;
});
