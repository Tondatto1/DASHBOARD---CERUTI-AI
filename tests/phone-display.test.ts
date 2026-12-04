import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPhoneE164 } from '../src/dashboard/phone-format.ts';
import { teamPhoneDisplay } from '../src/dashboard/team.ts';

test('formats Brazilian E.164 without changing the stored value', () => {
  assert.equal(formatPhoneE164('+5511951211193'), '+55 (11) 95121-1193');
  assert.equal(formatPhoneE164('+551132123456'), '+55 (11) 3212-3456');
  assert.equal(formatPhoneE164(null), null);
  assert.equal(formatPhoneE164('+442079460123'), '+442079460123');
});

test('team phone display uses the shared formatter for API E.164', () => {
  const member = {
    phone: { activePhoneE164: '+5511951211193', requestedPhoneE164: null, display: null, status: 'ACTIVE' },
  } as Parameters<typeof teamPhoneDisplay>[0];
  assert.equal(teamPhoneDisplay(member), '+55 (11) 95121-1193');
});
