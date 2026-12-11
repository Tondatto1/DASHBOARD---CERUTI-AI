import { useRef, useState } from 'react';
import { ArrowLeft, CalendarDays, LoaderCircle, LockKeyhole } from 'lucide-react';
import type { DashboardOrganizationOption } from '../auth/api';
import { agentCampoCalendarConnectError, beginAgentCampoCalendarOAuthAttempt, redeemAgentCampoCalendarTicket } from '../calendar/agent-campo-connect';

interface AgentCampoCalendarConnectProps {
  ticket: string | null;
  accessToken?: string;
  organizationId?: string;
  organizations?: DashboardOrganizationOption[];
  onChooseOrganization?: () => void;
  onSwitchAccount?: () => void;
}

export function AgentCampoCalendarConnect({ ticket, accessToken, organizationId, organizations = [], onChooseOrganization, onSwitchAccount }: AgentCampoCalendarConnectProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowOrganizationChange, setAllowOrganizationChange] = useState(false);
  const startedRef = useRef(false);
  const canChangeOrganization = organizations.length > 1 && Boolean(onChooseOrganization);

  const connect = async () => {
    if (!ticket || !accessToken || !organizationId || startedRef.current) return;
    startedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const result = await redeemAgentCampoCalendarTicket(accessToken, organizationId, ticket);
      try { beginAgentCampoCalendarOAuthAttempt(window.sessionStorage); }
      catch { beginAgentCampoCalendarOAuthAttempt(undefined); }
      window.location.assign(result.authorizationUrl);
    } catch (cause) {
      const result = agentCampoCalendarConnectError(cause);
      setError(result.message);
      setAllowOrganizationChange(result.kind === 'session-mismatch' && canChangeOrganization);
      setSubmitting(false);
    }
  };

  const missingTicket = !ticket;
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-[#03170d] to-slate-950 px-4 py-8 text-slate-900">
      <section aria-labelledby="agent-calendar-connect-title" className="relative z-10 w-full max-w-lg rounded-3xl border border-emerald-400/30 bg-white p-6 shadow-2xl shadow-black/40 ring-1 ring-white/20 sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00875a]">
          {missingTicket ? <LockKeyhole aria-hidden="true" className="h-6 w-6" /> : <CalendarDays aria-hidden="true" className="h-6 w-6" />}
        </div>
        <h1 id="agent-calendar-connect-title" className="mt-6 text-center text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          {missingTicket ? 'Link de conexão indisponível' : 'Conecte seu Google Calendar'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-center text-sm leading-6 text-slate-600 sm:text-base">
          {missingTicket
            ? 'Este link está inválido ou incompleto. Volte ao Agent Campo pelo WhatsApp e solicite um novo link.'
            : 'Vincule sua agenda ao Ceruti para consultar e organizar seus compromissos diretamente pelo WhatsApp.'}
        </p>
        {error && <p role="alert" className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-950">{error}</p>}
        <div className="mt-7 grid gap-3">
          {!missingTicket && !error && <button
            type="button"
            onClick={() => void connect()}
            disabled={submitting || !accessToken || !organizationId}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#00a83e] px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? <><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />Abrindo Google…</> : 'Conectar com Google'}
          </button>}
          {allowOrganizationChange && <button type="button" onClick={onChooseOrganization} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
            Selecionar outra organização
          </button>}
          {error && (error.includes('Entre com a conta') || error.includes('Sua sessão expirou')) && onSwitchAccount && <button type="button" onClick={onSwitchAccount} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
            Entrar com outra conta
          </button>}
          <a href="/?tab=calendario" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />Voltar ao Dashboard
          </a>
        </div>
      </section>
    </main>
  );
}
