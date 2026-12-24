// A session is a data point only if nothing technical went wrong in it. Without this, a signal
// that throws reads as "this remedy does not work" and a crashed page reads as a lockout.
// execute() in measure.mjs calls it on every row; a throw marks that execution 'error'.
export function assertUsableRow(row, { cohort, credentialId, appOptions }) {
  const { signal = false, acceptedList = 'off', signinFlow = 'autofill' } = appOptions;
  if (row.finalState === 'error') {
    const failedCheck = row.passkeyResult === 'ok' || row.passkeyResult === 'unknown_credential' ? null : row.passkeyResult;
    throw new Error(`page error: ${row.errorName ?? failedCheck ?? 'no reason recorded'}`);
  }
  if (row.passwordResult === 'bad_credentials') throw new Error('the harness password was refused');
  if (row.signalError !== null) throw new Error(`signal failed: ${row.signalError}`);

  // The arm's own signals, no more and no fewer: catches an arm running another configuration.
  const expected = [];
  if (signal && row.passkeyResult === 'unknown_credential') expected.push('unknownCredential');
  if (acceptedList !== 'off' && row.success) expected.push('allAcceptedCredentials');
  if (row.signalled.join() !== expected.join()) throw new Error(`signals sent [${row.signalled}], expected [${expected}]`);

  if (signinFlow === 'username-first') {
    const listed = row.autofill === 'credential';
    if (listed !== (cohort === 'valid')) throw new Error(`username-first: passkey listed is ${listed} for cohort ${cohort}`);
  } else if (row.autofill === 'none' && row.credentialsBefore.includes(credentialId)) {
    throw new Error('a passkey is on the device but not offered');
  }
}
