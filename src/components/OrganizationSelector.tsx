import type { DashboardOrganizationOption } from "../auth/api";

interface OrganizationSelectorProps {
  organizations: DashboardOrganizationOption[];
  error?: string;
  onSelect: (organizationId: string) => Promise<void>;
}

export function OrganizationSelector({ organizations, error, onSelect }: OrganizationSelectorProps) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <h1 className="text-2xl font-black text-slate-900">Escolha a organização</h1>
        <p className="mt-2 text-sm text-slate-500">Selecione explicitamente o contexto que deseja acessar.</p>
        {error && <p role="alert" className="mt-4 text-sm font-medium text-red-600">{error}</p>}
        <div className="mt-6 space-y-3">
          {organizations.map((organization) => (
            <button key={organization.id} type="button" onClick={() => void onSelect(organization.id)} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition hover:border-emerald-400 hover:bg-emerald-50">
              <span className="flex items-center justify-between gap-3">
                <span>{organization.name}</span>
                {organization.role && <span className="text-xs font-bold uppercase tracking-wide text-slate-400">{organization.role}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
