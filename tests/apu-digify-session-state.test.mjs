import test from 'node:test';
import assert from 'node:assert/strict';
import {getDigifySessionStatus,MAX_VERIFICATION_AGE_MS} from '../lib/apu/digify-session-state.mjs';
const now=Date.parse('2026-12-14T23:40:00Z');
const at=n=>new Date(n).toISOString();
const valid={verified_artifact_present:true,session_expires_at:at(now+60000),session_verified_at:at(now-1000)};
test('saving credentials does not establish a session',()=>{
 assert.equal(getDigifySessionStatus(null,now),'not-connected');
 assert.equal(getDigifySessionStatus({},now),'unverified');
 assert.equal(getDigifySessionStatus({...valid,verified_artifact_present:false},now),'unverified');
 assert.equal(getDigifySessionStatus({...valid,session_verified_at:at(now+1)},now),'unverified');
});
test('only a fresh, valid provider-verified session is considered connected',()=>{
 assert.equal(getDigifySessionStatus(valid,now),'connected');
 assert.equal(getDigifySessionStatus({...valid,session_verified_at:at(now-MAX_VERIFICATION_AGE_MS-1)},now),'needs-check');
 assert.equal(getDigifySessionStatus({...valid,session_expires_at:at(now)},now),'reconnect-required');
 assert.equal(getDigifySessionStatus({...valid,revoked_at:at(now-1)},now),'reconnect-required');
});
