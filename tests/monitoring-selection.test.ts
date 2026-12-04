import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  loadAllTeamMembers,
  sortMonitoringMembers,
  type TeamMember,
} from '../src/dashboard/team.ts';
import {
  createLatestMonitoringLoader,
  monitoringSelectionState,
} from '../src/dashboard/monitoring.ts';

function member(input: Partial<TeamMember> & Pick<TeamMember, 'membershipId' | 'name'>): TeamMember {
  return {
    membershipId: input.membershipId,
    name: input.name,
    email: null,
    emailLabel: 'Sem e-mail cadastrado',
    roles: ['SELLER'],
    membershipStatus: 'ACTIVE',
    membershipStatusLabel: 'Ativo',
    roleLabel: 'Vendedor',
    assignmentStatus: 'ACTIVE',
    phone: {
      activePhoneE164: '+5511999990000',
      requestedPhoneE164: null,
      display: '+5511999990000',
      status: 'ACTIVE',
    },
    phoneStatusLabel: 'Ativo',
    lastUsageAt: null,
    lastUsedLabel: 'Sem registros',
    ...input,
  };
}

test('loads all paginated team pages before choosing the first member', async () => {
  const cursors: Array<string | undefined> = [];
  const pages = new Map<string | undefined, { items: TeamMember[]; nextCursor: string | null }>([
    [undefined, { items: [member({ membershipId: 'z-1', name: 'Zelia' })], nextCursor: 'next' }],
    ['next', { items: [member({ membershipId: 'a-1', name: 'Ana' })], nextCursor: null }],
  ]);

  const all = await loadAllTeamMembers(async (cursor) => {
    cursors.push(cursor);
    return pages.get(cursor)!;
  });

  assert.deepEqual(cursors, [undefined, 'next']);
  assert.equal(sortMonitoringMembers(all)[0].membershipId, 'a-1');
});

test('loads a long member list for the selector instead of truncating it to the first page', async () => {
  const rows = Array.from({ length: 70 }, (_, index) => member({
    membershipId: `member-${index}`,
    name: `Colaborador ${String(index).padStart(2, '0')}`,
  }));
  const all = await loadAllTeamMembers(async (cursor) => {
    const start = cursor ? Number(cursor) : 0;
    const items = rows.slice(start, start + 25);
    const nextCursor = start + items.length < rows.length ? String(start + items.length) : null;
    return { items, nextCursor };
  });
  assert.equal(all.length, 70);
  assert.equal(sortMonitoringMembers(all).at(-1)?.membershipId, 'member-69');
});

test('includes OWNER and inactive members, then sorts by name and membershipId', () => {
  const selected = sortMonitoringMembers([
    member({ membershipId: 'z-2', name: 'Bruno' }),
    member({ membershipId: 'z-1', name: 'Bruno' }),
    member({ membershipId: 'owner-1', name: 'Ana', roles: ['OWNER', 'SELLER'] }),
    member({ membershipId: 'inactive-1', name: 'Aline', membershipStatus: 'SUSPENDED' }),
    member({ membershipId: 'pending-1', name: 'Alice', assignmentStatus: 'PROVISIONING' }),
    member({ membershipId: 'not-seller-1', name: 'Aaron', roles: ['OWNER'] }),
    member({ membershipId: 'removed-1', name: 'Aardvark', membershipStatus: 'REMOVED' }),
  ]);

  assert.deepEqual(selected.map((item) => item.membershipId), [
    'not-seller-1',
    'pending-1',
    'inactive-1',
    'owner-1',
    'z-1',
    'z-2',
  ]);
});

test('keeps non-REMOVED OWNER and inactive members while excluding REMOVED members', () => {
  const selected = sortMonitoringMembers([
    member({ membershipId: 'owner', name: 'Owner', roles: ['OWNER'] }),
    member({ membershipId: 'inactive', name: 'Inactive', membershipStatus: 'SUSPENDED' }),
    member({ membershipId: 'removed', name: 'Removed', membershipStatus: 'REMOVED' }),
  ]);

  assert.deepEqual(selected.map((item) => item.membershipId), ['inactive', 'owner']);
});

test('reports an explicit empty selection only when the paginated team list is empty', () => {
  assert.deepEqual(monitoringSelectionState([]), { kind: 'empty' });
  assert.deepEqual(
    monitoringSelectionState(sortMonitoringMembers([
      member({ membershipId: 'removed-only', name: 'Removed', membershipStatus: 'REMOVED' }),
    ])),
    { kind: 'empty' },
  );
  assert.deepEqual(
    monitoringSelectionState(sortMonitoringMembers([
      member({ membershipId: 'inactive', name: 'Inactive', membershipStatus: 'SUSPENDED' }),
    ])),
    { kind: 'ready' },
  );
});

test('only the latest monitoring request can publish its result', async () => {
  const loader = createLatestMonitoringLoader();
  let resolveOld!: (value: string) => void;
  let resolveNew!: (value: string) => void;
  const old = loader.run(() => new Promise<string>((resolve) => { resolveOld = resolve; }));
  const newer = loader.run(() => new Promise<string>((resolve) => { resolveNew = resolve; }));

  resolveOld('old');
  resolveNew('new');

  assert.equal(await old, undefined);
  assert.equal(await newer, 'new');
});
