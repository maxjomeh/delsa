import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';

function binding(identity) {
  const {accountId,revision,website,expiresAt}=identity;
  if (!accountId || !revision || !website || !Number.isSafeInteger(expiresAt))
    throw new Error('Invalid enrollment');
  return Buffer.from(JSON.stringify(['apu-browser-v1',accountId,revision,website,expiresAt]));
}

export function sealState(state,key,identity) {
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(binding(identity));
  const body=Buffer.concat([cipher.update(JSON.stringify(state)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),body]);
}

export function openState(bytes,key,identity,now=Date.now()) {
  if(identity.revoked || identity.expiresAt<=now) throw new Error('Reconnect required');
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  cipher.setAAD(binding(identity));
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
}
