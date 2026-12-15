import { getDigifySessionStatus } from './digify-session-state.mjs';

export const apuCustomerIdIsValid = (id) =>
  typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

// Called only after the admin route verifies the caller's role. This projection
// deliberately excludes credentials, session artifacts and credential revision.
export async function readAdminDigifyStatus(service, id) {
  if (!apuCustomerIdIsValid(id)) return { available: false };
  const { data, error } = await service.from('apu_digify_secrets')
    .select('verified_artifact_present,session_verified_at,session_expires_at,revoked_at')
    .eq('user_id', id).maybeSingle();
  if (error) return { available: false };
  return { available: true, saved: !!data, status: getDigifySessionStatus(data) };
}
