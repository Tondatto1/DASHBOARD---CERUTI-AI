import { parseOAuthCallback } from '../calendar/oauth-callback';

export type DashboardTab = 'visao-geral' | 'equipe' | 'monitoramento' | 'calendario' | 'crm' | 'planos';

export function dashboardTabQueryValue(tab: DashboardTab): string {
  return tab === 'visao-geral' ? 'geral' : tab;
}

export function canAccessDashboardTab(tab: DashboardTab, roles: readonly string[]) {
  if (tab === 'planos') return roles.includes('OWNER');
  if (tab === 'equipe') return roles.includes('OWNER') || roles.includes('SELLER');
  return true;
}

export function initialDashboardTab(
  search: string,
  capabilities: { automaticScheduling?: boolean; intelligentCrm?: boolean },
  roles: readonly string[] = ['OWNER'],
): DashboardTab {
  const params = new URLSearchParams(search);
  const candidate = parseOAuthCallback(`https://dashboard.ceruti.local/${search}`) && capabilities.automaticScheduling === true ? 'calendario'
    : (params.get('deal') || params.get('tab') === 'crm') && capabilities.intelligentCrm === true ? 'crm'
      : params.get('tab') === 'geral' ? 'visao-geral'
        : params.get('tab') === 'planos' ? 'planos'
          : params.get('tab') === 'monitoramento' ? 'monitoramento'
            : params.get('tab') === 'calendario' && capabilities.automaticScheduling === true ? 'calendario'
              : params.get('tab') === 'equipe' ? 'equipe'
                : 'visao-geral';
  if (canAccessDashboardTab(candidate, roles)) return candidate;
  return 'visao-geral';
}

export function initialRestrictedDashboardTab(search: string, roles: readonly string[] = ['OWNER']): DashboardTab {
  const selected = new URLSearchParams(search).get('tab');
  const candidate: DashboardTab = selected === 'geral' ? 'visao-geral'
    : selected === 'equipe' ? 'equipe'
      : selected === 'monitoramento' ? 'monitoramento'
        : selected === 'calendario' ? 'calendario'
          : selected === 'crm' ? 'crm'
            : selected === 'planos' ? 'planos'
              : 'visao-geral';
  return canAccessDashboardTab(candidate, roles) ? candidate : 'visao-geral';
}
