// A technical fault must never become a data point (docs/method.md section 9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertUsableRow } from '../../harness/validity.mjs';

const ID = 'cred-1';
const passkeyOk = { autofill: 'credential', passkeyResult: 'ok', passwordResult: null, signalled: [], signalError: null, errorName: null, finalState: 'signed-in', success: true, credentialsBefore: [ID] };
const staleThenPassword = { ...passkeyOk, passkeyResult: 'unknown_credential', passwordResult: 'ok' };
const passwordOnly = { ...passkeyOk, autofill: 'none', passkeyResult: null, passwordResult: 'ok', errorName: 'NotAllowedError', credentialsBefore: [] };
const context = { cohort: 'valid', credentialId: ID, appOptions: { signal: false } };
const check = (row, over = {}) => () => assertUsableRow(row, { ...context, ...over });
const first = { appOptions: { signinFlow: 'username-first' } };

test('sound rows pass: passkey, stale passkey then password, password only, lockout', () => {
  check(passkeyOk)();
  check(staleThenPassword, { cohort: 'stale' })();
  check(passwordOnly, { cohort: 'nopasskey', credentialId: null })();
  check({ ...passwordOnly, passwordResult: 'no_password', finalState: 'password', success: false }, { cohort: 'stale-nopw' })();
});

test('a signal that threw is refused', () => {
  assert.throws(check({ ...staleThenPassword, signalError: 'SecurityError' }, { cohort: 'stale', appOptions: { signal: true } }), /signal failed: SecurityError/);
});

test('a signal the arm should have sent, but did not, is refused', () => {
  assert.throws(check(staleThenPassword, { cohort: 'stale', appOptions: { signal: true } }), /signals sent \[\], expected \[unknownCredential\]/);
  assert.throws(check(passkeyOk, { appOptions: { acceptedList: 'correct' } }), /expected \[allAcceptedCredentials\]/);
});

test('a signal the arm should not have sent is refused', () => {
  assert.throws(check({ ...staleThenPassword, signalled: ['unknownCredential'] }, { cohort: 'stale' }), /expected \[\]/);
});

test('both signals in one session are expected when both are on', () => {
  check({ ...staleThenPassword, signalled: ['unknownCredential', 'allAcceptedCredentials'] }, { cohort: 'stale', appOptions: { signal: true, acceptedList: 'correct' } })();
});

test('a page that ended in state error is refused, not counted as a lockout', () => {
  assert.throws(check({ ...passkeyOk, passkeyResult: 'verification_failed', finalState: 'error', success: false }), /page error: verification_failed/);
  assert.throws(check({ ...passwordOnly, passwordResult: null, errorName: 'SyntaxError', finalState: 'error', success: false }, { cohort: 'nopasskey' }), /page error: SyntaxError/);
});

test('a refused harness password is refused, not counted as a lockout', () => {
  assert.throws(check({ ...passwordOnly, passwordResult: 'bad_credentials', finalState: 'password', success: false }, { cohort: 'nopasskey' }), /password was refused/);
});

test('autofill: a passkey on the device that was not offered is refused', () => {
  assert.throws(check({ ...passwordOnly, credentialsBefore: [ID] }), /on the device but not offered/);
});

test('username-first: the server must list a passkey for the valid cohort and only for it', () => {
  check(passkeyOk, first)();
  check({ ...passwordOnly, errorName: null, credentialsBefore: [ID] }, { ...first, cohort: 'stale' })();
  assert.throws(check({ ...passwordOnly, errorName: null, credentialsBefore: [ID] }, first), /cohort valid/);
  assert.throws(check(passkeyOk, { ...first, cohort: 'stale' }), /cohort stale/);
});
