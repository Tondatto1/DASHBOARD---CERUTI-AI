import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dashboardSidebarIdentity } from '../src/auth/session.ts';
import type { DashboardSession } from '../src/auth/api.ts';

function session(userId: string, roles: DashboardSession['organization']['roles'], user?: DashboardSession['user']): DashboardSession {
  return {
    userId,
    ...(user ? { user } : {}),
    organization: {
      id: 'org', name: 'Organização', membershipId: 'member', roles, dashboardAccessMode: 'FULL', plan: null,
      capabilities: { overview: false, team: false, monitoring: false, automaticScheduling: false, intelligentCrm: false },
    },
    availableOrganizations: [],
  };
}

test('sidebar identity is derived from the current session role and does not persist prior profile values', () => {
  const cristianSession = dashboardSidebarIdentity(session('authenticated-user-1', ['OWNER'], { id: 'authenticated-user-1', name: 'Cristian', email: 'cristian@gmail.com' }));
  const nextSession = dashboardSidebarIdentity(session('authenticated-user-2', ['SELLER']));

  assert.deepEqual(cristianSession, { displayName: 'Cristian', email: 'cristian@gmail.com', initials: 'C', role: 'Gestor' });
  assert.deepEqual(nextSession, { displayName: 'Usuário', initials: 'U', role: 'Vendedor' });
  assert.doesNotMatch(JSON.stringify([cristianSession, nextSession]), /C1 Smoke Owner|OWNER/);
});
