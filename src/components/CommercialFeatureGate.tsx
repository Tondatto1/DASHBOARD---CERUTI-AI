import type { ReactNode } from 'react';
import { LockKeyhole } from 'lucide-react';

interface CommercialFeatureGateProps {
  featureName: string;
  requiredPlan: string;
  allowed: boolean;
  children: ReactNode;
}

export function CommercialFeatureGate({ featureName, requiredPlan, allowed, children }: CommercialFeatureGateProps) {
  if (allowed) return <>{children}</>;

  return (
    <section
      role="status"
      aria-label={`${featureName} indisponível`}
      className="flex min-h-[min(60vh,520px)] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-5 py-12 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm">
        <LockKeyhole aria-hidden="true" className="h-5 w-5" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-slate-700">{featureName} indisponível</h2>
      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
        Este conteúdo está disponível a partir do plano {requiredPlan}.
      </p>
    </section>
  );
}
