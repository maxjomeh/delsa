export const MAX_VERIFICATION_AGE_MS = 15 * 60 * 1000;

// Read-only status. No credentials or session artifacts are returned by the API.
export function getDigifySessionStatus(row, now=Date.now()) {
 if(!row)return 'not-connected';
 if(row.revoked_at)return 'reconnect-required';
 const expiry=Date.parse(row.session_expires_at);
 const checked=Date.parse(row.session_verified_at);
 if(Number.isFinite(expiry)&&expiry<=now)return 'reconnect-required';
 if(!row.verified_artifact_present||!Number.isFinite(expiry)||!Number.isFinite(checked)||checked>now)return 'unverified';
 return now-checked<=MAX_VERIFICATION_AGE_MS?'connected':'needs-check';
}
