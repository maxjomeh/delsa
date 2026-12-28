import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createDigifySessionStore } from '../lib/apu/digify-session-store.mjs';

const t0 = Date.parse('2026-12-15T08:00:00Z');
const expiresAt = new Date(t0 + 60_000).toISOString();
function fixture() {
  let now = t0;
  const rows = [
    { user_id: 'pilot-a', credential_revision: 'revision-a', session_ciphertext: null, revoked_at: null },
    { user_id: 'pilot-b', credential_revision: 'revision-b', session_ciphertext: null, revoked_at: null },
  ];
  const service = {
    from(table) {
      assert.equal(table, 'apu_digify_secrets');
      const filters = [];
      let update;
      return {
        select() { return this; },
        update(values) { update = values; return this; },
        eq(key, value) { filters.push((row) => row[key] === value); return this; },
        is(key, value) { return this.eq(key, value); },
        async maybeSingle() {
          const row = rows.find((r) => filters.every((filter) => filter(r)));
          if (row && update) Object.assign(row, update);
          return { data: row ? { ...row } : null, error: null };
        },
      };
    },
  };
  const key = randomBytes(32).toString('base64');
  const makeStore = () => createDigifySessionStore(service, key, () => now);
  return { rows, makeStore, setClock: (time) => { now = time; } };
}
const candidate = { accountId: 'pilot-a', revision: 'revision-a', artifact: 'fabricated-provider-reference', expiresAt };

test('round trip survives a new store instance without plaintext persistence', async () => {
  const { rows, makeStore } = fixture();
  assert.equal(await makeStore().saveVerified(candidate), true);
  assert.match(rows[0].session_ciphertext, /^v1\./);
  assert.ok(!JSON.stringify(rows).includes(candidate.artifact));
  assert.deepEqual(await makeStore().loadCandidate('pilot-a'),
    { artifact: candidate.artifact, revision: candidate.revision, expiresAt });
  assert.equal(await makeStore().loadCandidate('pilot-b'), null);
});

test('prevents overwriting a session or attaching it after credential replacement', async () => {
  const { rows, makeStore } = fixture();
  assert.equal(await makeStore().saveVerified({ ...candidate, revision: 'stale' }), false);
  assert.equal(await makeStore().saveVerified(candidate), true);
  assert.equal(await makeStore().saveVerified({ ...candidate, artifact: 'replacement' }), false);
  rows[0].credential_revision = 'revision-rotated';
  assert.equal(await makeStore().loadCandidate('pilot-a'), null);
});

test('rejects an artifact copied to another tenant and one that was tampered with', async () => {
  const { rows, makeStore } = fixture();
  await makeStore().saveVerified(candidate);
  Object.assign(rows[1], { ...rows[0], user_id: 'pilot-b' });
  assert.equal(await makeStore().loadCandidate('pilot-b'), null);
  const p = rows[0].session_ciphertext.split('.');
  p[3] = Buffer.from('different').toString('base64url');
  rows[0].session_ciphertext = p.join('.');
  assert.equal(await makeStore().loadCandidate('pilot-a'), null);
});

test('expired or revoked sessions never restore; invalid expiry cannot be saved', async () => {
  const { rows, makeStore, setClock } = fixture();
  const store = makeStore();
  await assert.rejects(store.saveVerified({ ...candidate, expiresAt: '' }), /Invalid Digify session/);
  await store.saveVerified(candidate);
  rows[0].revoked_at = new Date(t0 + 1).toISOString();
  assert.equal(await store.loadCandidate('pilot-a'), null);
  rows[0].revoked_at = null;
  setClock(Date.parse(expiresAt));
  assert.equal(await store.loadCandidate('pilot-a'), null);
});
