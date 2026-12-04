import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const loginSource = readFileSync(new URL('../src/components/Login.tsx', import.meta.url), 'utf8');

test('login password visibility is controlled by an accessible eye button without changing authentication', () => {
  assert.match(loginSource, /const \[showPassword, setShowPassword\] = useState\(false\)/u);
  assert.match(loginSource, /type=\{showPassword \? "text" : "password"\}/u);
  assert.match(loginSource, /autoComplete="current-password"/u);
  assert.match(loginSource, /value=\{password\} onChange=\{\(event\) => setPassword\(event\.target\.value\)\}/u);
  assert.match(loginSource, /type="button"[\s\S]*?aria-label=\{showPassword \? "Ocultar senha" : "Mostrar senha"\}[\s\S]*?onClick=\{\(\) => setShowPassword\(\(visible\) => !visible\)\}/u);
  assert.match(loginSource, /\{showPassword \? <EyeOff[^>]*aria-hidden="true" \/> : <Eye[^>]*aria-hidden="true" \/>\}/u);
  assert.doesNotMatch(loginSource, /type="checkbox"|Mostrar senha<\/span>/u);
  assert.match(loginSource, /await onLogin\(email, password\)/u);
});
