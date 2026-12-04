import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatFullName, formatShortName, getInitials } from '../src/dashboard/user-name';

test('full names use Brazilian display casing, lowercase connectors, and preserve diacritics', () => {
  assert.equal(formatFullName('  Felipe   george moraes da silva  '), 'Felipe George Moraes da Silva');
  assert.equal(formatFullName('maria das dores e santos'), 'Maria das Dores e Santos');
  assert.equal(formatFullName('joão d’ávila'), 'João D’Ávila');
  assert.equal(formatFullName('joão d’Ávila'), 'João D’Ávila');
});

test('hyphenated names capitalize each part while intentional mixed case remains intact', () => {
  assert.equal(formatFullName('ana-maria de souza'), 'Ana-Maria de Souza');
  assert.equal(formatFullName('McDonald O’Neil'), 'McDonald O’Neil');
  assert.equal(formatFullName('eBay iPhone'), 'eBay iPhone');
  assert.equal(formatFullName('FELIPE JR'), 'Felipe JR');
});

test('empty and single-word names are safe and whitespace is collapsed', () => {
  assert.equal(formatFullName('   '), '');
  assert.equal(formatFullName('felipe'), 'Felipe');
  assert.equal(formatShortName('  '), '');
  assert.equal(getInitials(''), '?');
});

test('short names use the first two names and fall back to full names for collisions', () => {
  assert.equal(formatShortName('felipe george moraes da silva'), 'Felipe George');
  assert.equal(formatShortName('felipe da silva'), 'Felipe da Silva');
  assert.equal(formatShortName('felipe silva junior', ['Felipe Silva Junior', 'Felipe Silva Neto']), 'Felipe Silva Junior');
  assert.equal(formatShortName('felipe george'), 'Felipe George');
});

test('initials follow the first two displayed names and ignore lowercase connectors', () => {
  assert.equal(getInitials('felipe george moraes da silva'), 'FG');
  assert.equal(getInitials('felipe da silva'), 'FS');
  assert.equal(getInitials('ana-maria silva'), 'AS');
});
