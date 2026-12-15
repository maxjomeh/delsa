import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { apuCustomerIdIsValid, readAdminDigifyStatus } from '../lib/apu/admin-digify-status.mjs';

const id = '00000000-0000-4000-8000-000000000001';
const route = readFileSync(new URL('../app/api/admin/platform-credentials/route.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '').replace(/^export /gm, '');
const request = (target = id) => new Request('https://delsa.test/api/admin/platform-credentials?apuCustomerId=' + target);
const snapshot = (input) => JSON.parse(JSON.stringify(input));

function setup({ role = 'admin', loggedIn = true, data, error } = {}) {
  let queried = 0;
  const getter = runInNewContext(route + '\nGET', {
    URL, process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'not-called', SUPABASE_SERVICE_ROLE_KEY: 'test-key' } },
    NextResponse: { json: (body, options = {}) => ({ body, ...options }) },
    createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: loggedIn ? { id } : null } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role } }) }) }) }),
    }),
    createService: () => ({
      from(table) {
        queried++;
        assert.equal(table, 'apu_digify_secrets');
        return {
          select(fields) {
            assert.equal(fields, 'verified_artifact_present,session_verified_at,session_expires_at,revoked_at');
            return { eq: (key, val) => {
              assert.equal(key, 'user_id');
              assert.equal(val, id);
              return { maybeSingle: async () => ({ data, error }) };
            } };
          },
        };
      },
    }),
    apuCustomerIdIsValid, readAdminDigifyStatus,
  });
  return { getter, queries: () => queried };
}

test('status is admin-only and invalid IDs never touch the service table', async () => {
  for (const [options, code] of [[{ loggedIn: false }, 401], [{ role: 'user' }, 403], [{}, 400]]) {
    const { getter, queries } = setup(options);
    assert.equal((await getter(request('not-a-customer'))).status, code);
    assert.equal(queries(), 0);
  }
});

test('admin sees the state of a customer-saved row, never private values', async () => {
  const { getter, queries } = setup({ data: {
    verified_artifact_present: false, ciphertext: 'fake secret', session_ciphertext: 'fake session',
  } });
  const { body, headers } = await getter(request());
  assert.deepEqual(snapshot(body), { available: true, saved: true, status: 'unverified' });
  assert.match(headers['Cache-Control'], /no-store/);
  assert.equal(queries(), 1);
});

test('absence, expired session and database unavailable are distinct', async () => {
  for (const [input, expected] of [
    [{ data: null }, { available: true, saved: false, status: 'not-connected' }],
    [{ data: { session_expires_at: '2020-01-01T00:00:00Z' } }, { available: true, saved: true, status: 'reconnect-required' }],
    [{ error: { code: '42P01' } }, { available: false }],
  ]) {
    assert.deepEqual(snapshot((await setup(input).getter(request())).body), expected);
  }
});
