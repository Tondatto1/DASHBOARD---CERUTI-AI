import { Monitoring } from './Monitoring';
import type { DashboardMonitoringPeriod } from '../dashboard/monitoring';

export interface SellerMonitoringProps {
  key?: string;
  accessToken: string;
  organizationId: string;
  roles?: readonly string[];
  currentMembershipId?: string;
  currentUserName?: string;
  monitoringPeriod: DashboardMonitoringPeriod;
  onMonitoringPeriodChange(period: DashboardMonitoringPeriod): void;
}

export function SellerMonitoring({ accessToken, organizationId, roles = ['OWNER'], currentMembershipId = '', currentUserName = 'Usuário', monitoringPeriod, onMonitoringPeriodChange }: SellerMonitoringProps) {
  return <Monitoring accessToken={accessToken} organizationId={organizationId} roles={roles} currentMembershipId={currentMembershipId} currentUserName={currentUserName} monitoringPeriod={monitoringPeriod} onMonitoringPeriodChange={onMonitoringPeriodChange} />;
}

export { Monitoring };
