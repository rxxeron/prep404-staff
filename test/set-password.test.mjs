import assert from 'node:assert/strict';
import test from 'node:test';
import { establishSessionFromLink, parseSetPasswordLink } from '../src/lib/set-password.ts';

test('parseSetPasswordLink handles tokens, token_hash OTP, PKCE code, and errors', () => {
  assert.deepEqual(
    parseSetPasswordLink({ search: '', hash: '#access_token=at&refresh_token=rt' }),
    { kind: 'tokens', accessToken: 'at', refreshToken: 'rt' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?token_hash=th&type=invite', hash: '' }),
    { kind: 'otp', tokenHash: 'th', type: 'invite' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?token_hash=th2&type=recovery', hash: '' }),
    { kind: 'otp', tokenHash: 'th2', type: 'recovery' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?code=abc', hash: '' }),
    { kind: 'code', code: 'abc' },
  );
  assert.equal(parseSetPasswordLink({ search: '', hash: '#error=access_denied' }).kind, 'error');
});

test('establishSessionFromLink verifies link and reports expired links clearly', async () => {
  const calls = [];
  const auth = {
    setSession: async (arg) => { calls.push(['setSession', arg]); return { data: { session: { ok: 1 } }, error: null }; },
    verifyOtp: async (arg) => { calls.push(['verifyOtp', arg]); return { data: { session: null }, error: { message: 'expired' } }; },
    exchangeCodeForSession: async (arg) => { calls.push(['exchangeCodeForSession', arg]); return { data: { session: { ok: 1 } }, error: null }; },
    getSession: async () => ({ data: { session: null }, error: null }),
  };

  let cleared = 0;
  const ok = await establishSessionFromLink(auth, { search: '', hash: '#access_token=a&refresh_token=r' }, () => { cleared++; });
  assert.equal(ok.ok, true);
  assert.equal(cleared, 1);

  const expired = await establishSessionFromLink(auth, { search: '?token_hash=old&type=recovery', hash: '' }, () => { cleared++; });
  assert.equal(expired.ok, false);
  assert.match(expired.message, /expired|already been used/i);
  assert.match(expired.message, /admin/i);
});
