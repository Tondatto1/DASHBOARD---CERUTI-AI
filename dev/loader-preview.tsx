import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence } from 'motion/react';

import '../src/index.css';
import { BrandLoadingScreen } from '../src/components/BrandLoadingScreen';

function LoaderPreview() {
  const [loading, setLoading] = useState(true);
  const [exitComplete, setExitComplete] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  function finishLoading() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setLoading(false);
  }

  function replay(waitMs: number) {
    if (loading || !exitComplete) return;
    setExitComplete(false);
    setLoading(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setLoading(false);
    }, waitMs);
  }

  return (
    <div className="relative min-h-dvh bg-gray-50 font-sans text-slate-800">
      <main className="mx-auto flex min-h-dvh max-w-4xl flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="h-12 w-12 rounded-2xl bg-emerald-600" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Dashboard pronto</h1>
        <p className="text-sm text-slate-500">Prévia local da construção por pontos, do rastro e do zoom de saída.</p>
      </main>
      <div className="fixed right-4 top-4 z-[120] flex flex-wrap justify-end gap-2 rounded-xl bg-white/95 p-2 shadow-lg">
        <button type="button" onClick={finishLoading} disabled={!loading} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-45">Dados prontos</button>
        <button type="button" onClick={() => replay(100)} disabled={loading || !exitComplete} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-45">Repetir rápido</button>
        <button type="button" onClick={() => replay(3000)} disabled={loading || !exitComplete} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-45">Ver construção</button>
        <button type="button" onClick={() => replay(1800)} disabled={loading || !exitComplete} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-45">Ver animação padrão</button>
      </div>
      <AnimatePresence initial={false} onExitComplete={() => setExitComplete(true)}>
        {loading && <BrandLoadingScreen key="loader-preview" />}
      </AnimatePresence>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><LoaderPreview /></StrictMode>);
