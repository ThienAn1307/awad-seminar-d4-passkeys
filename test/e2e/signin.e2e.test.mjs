// AC10 to AC16 and AC19 to AC21 of docs/app-contract.md: the app and the harness together, in Chrome for
// Testing with a CDP virtual authenticator. Needs app/server.mjs (Hải) to exist.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../../app/server.mjs';
import { launchBrowser } from '../../harness/browser.mjs';
import { enrollUser, labUser } from '../../harness/setup.mjs';
import { runSession } from '../../harness/session.mjs';

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser?.close(); });

async function withApp(options, fn) {
  const app = await startApp({ port: 0, ...options });
  try {
    return await fn(app.url);
  } finally {
    await app.close();
  }
}

for (const signal of [false, true]) {
  test(`AC10 valid passkey signs in from autofill (signal ${signal})`, () => withApp({ signal }, async (baseUrl) => {
    const u = await enrollUser({ browser, baseUrl, username: 'valid01', password: 'pw-0123456789abc', passkey: 'valid' });
    const s = await runSession({ ...u, baseUrl });
    assert.equal(s.autofill, 'credential');
    assert.equal(s.passkeyResult, 'ok');
    assert.equal(s.success, true);
    assert.equal(s.actions, 2);
    await u.context.close();
  }));
}

test('AC11 stale passkey without the signal: offered again in session 2, still on the authenticator', () => withApp({ signal: false }, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: 'pw-0123456789abc', passkey: 'stale' });
  const s1 = await runSession({ ...u, baseUrl });
  const s2 = await runSession({ ...u, baseUrl });
  for (const s of [s1, s2]) {
    assert.equal(s.passkeyResult, 'unknown_credential');
    assert.equal(s.success, true);
    assert.equal(s.actions, 5);
  }
  assert.equal((await u.auth.credentialIds()).length, 1);
  await u.context.close();
}));

test('AC12 stale passkey with the signal: removed after session 1, not offered in session 2', () => withApp({ signal: true }, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: 'pw-0123456789abc', passkey: 'stale' });
  const s1 = await runSession({ ...u, baseUrl });
  assert.deepEqual(s1.signalled, ['unknownCredential']);
  assert.deepEqual(s1.credentialsAfter, []);
  const s2 = await runSession({ ...u, baseUrl });
  assert.equal(s2.autofill, 'none');
  assert.equal(s2.actions, 3);
  assert.equal(s2.firstTry, true);
  await u.context.close();
}));

test('AC13 a browser without signalUnknownCredential still falls back to the password', () => withApp({ signal: true }, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: 'pw-0123456789abc', passkey: 'stale' });
  await u.context.addInitScript(() => { delete PublicKeyCredential.signalUnknownCredential; });
  const s = await runSession({ ...u, baseUrl });
  assert.notEqual(s.signalError, null);
  assert.equal(s.success, true);
  await u.context.close();
}));

for (const [acceptedList, expectedLeft] of [['incomplete', 0], ['correct', 1]]) {
  test(`AC14 probe: accepted list ${acceptedList} leaves ${expectedLeft} passkey on the laptop`, () => withApp({ signal: true, acceptedList }, async (baseUrl) => {
    const u = await enrollUser({ browser, baseUrl, username: 'probe01', password: null, passkey: 'valid', secondDevice: true });
    const s = await runSession({ ...u, baseUrl });
    assert.deepEqual(s.signalled, ['allAcceptedCredentials']);
    assert.equal((await u.auth.credentialIds()).length, expectedLeft);
    await u.context.close();
  }));
}

test('AC15 the server and the authenticator agree on the credential id after enrolment', () => withApp({}, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'valid01', password: 'pw-0123456789abc', passkey: 'valid' });
  const server = await labUser(u.page, baseUrl, 'valid01');
  assert.deepEqual(server.credentialIds, await u.auth.credentialIds());
  await u.context.close();
}));

const FIRST = { signinFlow: 'username-first' };
const PW = 'pw-0123456789abc';

test('AC16 username-first: the server lists exactly the passkeys of that user', () => withApp(FIRST, async (baseUrl) => {
  const a = await enrollUser({ browser, baseUrl, username: 'valid01', password: PW, passkey: 'valid' });
  const b = await enrollUser({ browser, baseUrl, username: 'valid02', password: PW, passkey: 'valid' });
  const res = await a.page.request.post(`${baseUrl}/api/signin/options`, { data: { username: 'valid01' } });
  assert.deepEqual((await res.json()).allowCredentials.map((c) => c.id), [a.user.credentialId]);
  await a.context.close();
  await b.context.close();
}));

test('AC19 username-first with a valid passkey: 3 actions, first try', () => withApp(FIRST, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'valid01', password: PW, passkey: 'valid' });
  const s = await runSession({ ...u, baseUrl, flow: 'username-first' });
  assert.equal(s.passkeyResult, 'ok');
  assert.equal(s.finalState, 'signed-in');
  assert.equal(s.firstTry, true);
  assert.equal(s.actions, 3);
  await u.context.close();
}));

test('AC20 username-first with a stale passkey: never offered, password works on the first try', () => withApp(FIRST, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: PW, passkey: 'stale' });
  const s = await runSession({ ...u, baseUrl, flow: 'username-first' });
  assert.equal(s.passkeyResult, null);
  assert.equal(s.firstTry, true);
  assert.equal(s.actions, 4);
  assert.equal(s.credentialsAfter.length, 1); // still on the device: hidden by the flow, not cleaned up
  await u.context.close();
}));

test('username-first: a passkey this device does not have is a harness error, not a data point', () => withApp(FIRST, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'valid01', password: PW, passkey: 'valid' });
  await u.auth.cdp.send('WebAuthn.clearCredentials', { authenticatorId: u.auth.authenticatorId });
  await assert.rejects(runSession({ ...u, baseUrl, flow: 'username-first' }), /passkey prompt failed: NotAllowedError/);
  // The user can still go on with the password.
  assert.equal(await u.page.isVisible('#next'), false);
  await u.page.fill('#password', PW, { timeout: 2000 });
  await u.page.click('#submit', { timeout: 2000 });
  await u.page.waitForFunction(() => document.body.dataset.state === 'signed-in', null, { timeout: 2000 });
  await u.context.close();
}));

test('username-first: an empty username stays on the first step', () => withApp(FIRST, async (baseUrl) => {
  const { context } = await enrollUser({ browser, baseUrl, username: 'nopass01', password: PW, passkey: 'none' });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/signin`);
  await page.waitForFunction(() => document.body.dataset.state === 'username');
  await page.click('#next');
  assert.notEqual(await page.textContent('#message'), '');
  assert.equal(await page.evaluate(() => document.body.dataset.state), 'username');
  assert.equal(await page.isVisible('#password'), false);
  await context.close();
}));

for (const [arm, options, offeredAgain] of [['accepted', { acceptedList: 'correct' }, true], ['unknown', { signal: true }, false]]) {
  test(`AC21 passkey-only account with a stale passkey, ${arm}: offered again in session 2 is ${offeredAgain}`, () => withApp(options, async (baseUrl) => {
    const u = await enrollUser({ browser, baseUrl, username: 'nopw01', password: null, passkey: 'stale' });
    const s1 = await runSession({ ...u, baseUrl });
    const s2 = await runSession({ ...u, baseUrl });
    assert.equal(s1.passkeyResult, 'unknown_credential');
    assert.equal(s2.autofill, offeredAgain ? 'credential' : 'none');
    assert.equal(s1.success || s2.success, false);
    await u.context.close();
  }));
}

test('username-first: Enter in the username field works like the next button', () => withApp(FIRST, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: PW, passkey: 'stale' });
  await u.page.goto(`${baseUrl}/signin`);
  await u.page.fill('#username', 'stale01');
  await u.page.press('#username', 'Enter');
  await u.page.waitForFunction(() => document.body.dataset.state === 'password', null, { timeout: 2000 });
  assert.equal(await u.page.isVisible('#password'), true);
  assert.equal(await u.page.textContent('#message'), '');
  await u.context.close();
}));

test('AC18 the default flow lists no credentials even for a user who has a passkey', () => withApp({}, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'valid01', password: PW, passkey: 'valid' });
  const res = await u.page.request.post(`${baseUrl}/api/signin/options`, { data: { username: 'valid01' } });
  assert.deepEqual((await res.json()).allowCredentials, []);
  await u.context.close();
}));

test('accepted: the list sent after a password sign-in clears the stale passkey', () => withApp({ acceptedList: 'correct' }, async (baseUrl) => {
  const u = await enrollUser({ browser, baseUrl, username: 'stale01', password: PW, passkey: 'stale' });
  const s1 = await runSession({ ...u, baseUrl });
  assert.equal(s1.passwordResult, 'ok');
  assert.deepEqual(s1.signalled, ['allAcceptedCredentials']);
  assert.deepEqual(s1.credentialsAfter, []);
  const s2 = await runSession({ ...u, baseUrl });
  assert.equal(s2.autofill, 'none');
  assert.equal(s2.firstTry, true);
  assert.equal(s2.actions, 3);
  await u.context.close();
}));
