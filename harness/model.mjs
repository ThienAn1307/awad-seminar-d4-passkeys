// The declared step model (docs/method.md section 5). The harness cannot see the
// autofill UI, so actions are counted from what it observes, not measured.
//
// obs.autofill:       'credential' (conditional get resolved), 'none' (it rejected with
//                     NotAllowedError), 'error' (any other error) or 'timeout' (it never
//                     settled); the last two are harness errors, not data points
// obs.passkeyResult:  'ok' | 'unknown_credential' | null (no passkey was tried)
// obs.flow:           'autofill' (default) or 'username-first' (method.md section 13), where
//                     'credential' means the server listed a passkey and the user used it
// obs.passwordResult: 'ok' | 'no_password' (passkey-only account) | null (not needed)

const PICK_AND_UV = 2; // pick the autofill entry, one UV gesture
const PASSWORD_PATH = 3; // fill username, fill password, click submit

// `before` is spent whatever happens next; typing the username is part of it in username-first.
const FLOWS = {
  autofill: { before: 0, passkey: PICK_AND_UV, password: PASSWORD_PATH, usernameFirst: false },
  'username-first': { before: 2, passkey: 1, password: 2, usernameFirst: true }, // username + next; UV; password + submit
};

export function scoreSession(obs) {
  const flow = FLOWS[obs.flow ?? 'autofill'];
  if (!flow) throw new Error(`unknown flow: ${obs.flow}`);
  if (obs.autofill === 'timeout') throw new Error('autofill did not settle within the timeout');
  if (obs.autofill !== 'credential' && obs.autofill !== 'none') throw new Error(`autofill failed: ${obs.autofill}`);
  if (obs.autofill !== 'credential' && obs.passkeyResult !== null) {
    throw new Error(`inconsistent session: passkeyResult ${obs.passkeyResult} without an offered passkey`);
  }

  let actions = flow.before;
  let keystrokes = flow.usernameFirst ? obs.usernameLength : 0;
  let failedAttempts = 0;

  if (obs.autofill === 'credential') {
    actions += flow.passkey;
    if (obs.passkeyResult === 'ok') {
      return { actions, keystrokes, firstTry: true, success: true, failedAttempts };
    }
    failedAttempts += 1;
  }

  const firstTry = failedAttempts === 0;
  if (obs.passwordResult === 'no_password') {
    // Nothing left to try: a lockout. Recovery is out of scope (method.md section 8).
    return { actions, keystrokes, firstTry: false, success: false, failedAttempts };
  }

  actions += flow.password;
  keystrokes += (flow.usernameFirst ? 0 : obs.usernameLength) + obs.passwordLength;
  const success = obs.passwordResult === 'ok';
  return { actions, keystrokes, firstTry: firstTry && success, success, failedAttempts };
}
