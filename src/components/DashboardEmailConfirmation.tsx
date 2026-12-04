import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { confirmMyTeamEmail, type ApiError } from '../auth/api';

type Props = {
  accessToken: string;
  organizationId: string;
  token: string;
  onConfirmed(): void;
};

function newIdempotencyKey() {
  return crypto.randomUUID();
}

export function DashboardEmailConfirmation({ accessToken, organizationId, token, onConfirmed }: Props) {
  const keyRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const [state, setState] = useState<{ status: 'loading' | 'error'; message?: string }>({ status: 'loading' });

  const confirm = useCallback(async () => {
    if (!keyRef.current) keyRef.current = newIdempotencyKey();
    setState({ status: 'loading' });
    try {
      await confirmMyTeamEmail(accessToken, organizationId, token, keyRef.current);
      onConfirmed();
    } catch (error) {
      const message = (error as Partial<ApiError> | null)?.message?.trim()
        || 'Não foi possível confirmar a alteração. Verifique se o link ainda é válido.';
      setState({ status: 'error', message });
    }
  }, [accessToken, onConfirmed, organizationId, token]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void confirm();
  }, [confirm]);

  return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A83E]">
        {state.status === 'loading' ? <LoaderCircle className="h-7 w-7 animate-spin" aria-hidden="true" /> : <CircleAlert className="h-7 w-7 text-rose-600" aria-hidden="true" />}
      </span>
      {state.status === 'loading' ? <>
        <h1 className="text-xl font-bold text-slate-900">Confirmando novo e-mail</h1>
        <p role="status" className="mt-2 text-sm text-slate-600">Estamos confirmando a alteração na organização selecionada.</p>
      </> : <>
        <h1 className="text-xl font-bold text-slate-900">Link de confirmação indisponível</h1>
        <p role="alert" className="mt-2 text-sm text-rose-700">{state.message}</p>
        <button type="button" onClick={() => void confirm()} className="mt-6 rounded-xl bg-[#00A83E] px-5 py-2.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2">Tentar novamente</button>
      </>}
    </section>
  </main>;
}
