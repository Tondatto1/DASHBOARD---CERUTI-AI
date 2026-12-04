import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deletePreviousWhatsAppDigit, formatBrazilianWhatsApp, toBrazilianWhatsAppE164 } from '../src/dashboard/phone-input.ts';

test('formats a Brazilian mobile number with +55 while typing or editing', () => {
  assert.equal(formatBrazilianWhatsApp('11999990000'), '+55 (11) 99999-0000');
  assert.equal(formatBrazilianWhatsApp('+5511999990000'), '+55 (11) 99999-0000');
});

test('formats an eight-digit local number and normalizes to the API E.164 contract', () => {
  assert.equal(formatBrazilianWhatsApp('1133334444'), '+55 (11) 3333-4444');
  assert.equal(toBrazilianWhatsAppE164('+55 (11) 99999-0000'), '+5511999990000');
});

test('preserves area code 55 when the user enters a local Brazilian number', () => {
  assert.equal(formatBrazilianWhatsApp('55999990000'), '+55 (55) 99999-0000');
  assert.equal(toBrazilianWhatsAppE164('55999990000'), '+5555999990000');
});

test('formats progressively when its own +55 prefix is present in a partial value', () => {
  assert.equal(formatBrazilianWhatsApp('+55 (1'), '+55 (1');
  assert.equal(formatBrazilianWhatsApp('+55 (11'), '+55 (11) ');
  assert.equal(formatBrazilianWhatsApp('+55 (11) 9'), '+55 (11) 9');
});

test('Backspace deletes local digits across mask punctuation but preserves the +55 prefix', () => {
  const afterDddDigit = deletePreviousWhatsAppDigit('+55 (55) ', 9);
  assert.deepEqual(afterDddDigit, { value: '+55 (5', caret: 6 });

  const afterLastLocalDigit = deletePreviousWhatsAppDigit(afterDddDigit.value, afterDddDigit.caret);
  assert.deepEqual(afterLastLocalDigit, { value: '+55 (', caret: 5 });
  assert.deepEqual(deletePreviousWhatsAppDigit(afterLastLocalDigit.value, afterLastLocalDigit.caret), {
    value: '+55 (',
    caret: 5,
  });
});
