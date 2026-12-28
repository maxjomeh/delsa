import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const fields = 'credential_revision,session_ciphertext,session_verified_at,session_expires_at,revoked_at';
const scope = (accountId, revision) => Buffer.from(JSON.stringify(['delsa', 'apu', 'digify-provider-session', 1, accountId, revision]));
const keyFrom = (secret) => {
  const key = Buffer.from(secret ?? '', 'base64');
  if (key.length !== 32) throw new Error('Digify session storage unavailable');
  return key;
};

// Server-only boundary. The caller must first verify authorization and obtain
// a resumable artifact and expiry from an approved, read-only provider check.
// Do not accept an artifact from a customer-facing request or a browser cookie.
export function createDigifySessionStore(service, secret, clock = Date.now) {
  const key = keyFrom(secret);
  const table = () => service.from('apu_digify_secrets');

  return {
    async saveVerified({ accountId, revision, artifact, expiresAt }) {
      const now = clock(), expiry = Date.parse(expiresAt);
      if (!accountId || !revision || typeof artifact !== 'string' || !artifact ||
          Buffer.byteLength(artifact) > 16_384 || !Number.isFinite(expiry) || expiry <= now) {
        throw new Error('Invalid Digify session');
      }
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(scope(accountId, revision));
      const encrypted = Buffer.concat([cipher.update(artifact, 'utf8'), cipher.final()]);
      const { data, error } = await table().update({
        session_ciphertext: ['v1', ...[iv, cipher.getAuthTag(), encrypted].map((x) => x.toString('base64url'))].join('.'),
        session_verified_at: new Date(now).toISOString(),
        session_expires_at: new Date(expiry).toISOString(),
        updated_at: new Date(now).toISOString(),
      }).eq('user_id', accountId).eq('credential_revision', revision)
        .is('revoked_at', null).is('session_ciphertext', null).select('user_id').maybeSingle();
      if (error) throw new Error('Digify session storage unavailable');
      return !!data;
    },

    // Returned artifacts are candidates for a new provider check, not proof
    // that the upstream session is still authenticated.
    async loadCandidate(accountId) {
      if (!accountId) return null;
      const { data, error } = await table().select(fields).eq('user_id', accountId).maybeSingle();
      if (error) throw new Error('Digify session storage unavailable');
      const now = clock();
      if (!data?.session_ciphertext || !data.credential_revision || data.revoked_at ||
          !(Date.parse(data.session_expires_at) > now) || !(Date.parse(data.session_verified_at) <= now)) return null;
      try {
        const [version, iv64, tag64, body64, extra] = data.session_ciphertext.split('.');
        if (version !== 'v1' || !iv64 || !tag64 || !body64 || extra !== undefined) return null;
        const iv = Buffer.from(iv64, 'base64url'), tag = Buffer.from(tag64, 'base64url');
        if (iv.length !== 12 || tag.length !== 16) return null;
        const decipher = createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAAD(scope(accountId, data.credential_revision));
        decipher.setAuthTag(tag);
        const artifact = Buffer.concat([decipher.update(Buffer.from(body64, 'base64url')), decipher.final()]).toString('utf8');
        return { artifact, revision: data.credential_revision, expiresAt: data.session_expires_at };
      } catch {
        return null;
      }
    },
  };
}
