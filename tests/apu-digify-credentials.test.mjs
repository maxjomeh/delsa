import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecipheriv} from 'node:crypto';
import {validateDigifyCredentials,sealDigifyCredentials} from '../lib/apu/digify-credentials.mjs';
test('credential input never accepts an account override or unsupported fields',()=>{
 assert.equal(validateDigifyCredentials({username:'u',password:'p',userId:'other'}),null);
 assert.equal(validateDigifyCredentials({username:'u',password:''}),null);
 assert.deepEqual(validateDigifyCredentials({username:' u ',password:' p '}),{username:'u',password:' p '});
});
test('credentials encrypt with random nonces and are bound to the customer',()=>{
 const key=Buffer.alloc(32,7), secret=key.toString('base64'), value={username:'test',password:'synthetic'};
 const sealed=sealDigifyCredentials(value,'one',secret);
 assert.notEqual(sealed,sealDigifyCredentials(value,'one',secret));
 const [,iv,tag,ciphertext]=sealed.split('.');
 function read(account){
  const d=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'));
  d.setAuthTag(Buffer.from(tag,'base64url'));d.setAAD(Buffer.from('delsa:apu:digify:v1:'+account));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(ciphertext,'base64url')),d.final()]));
 }
 assert.deepEqual(read('one'),value);
 assert.throws(()=>read('two'));
 assert.throws(()=>sealDigifyCredentials(value,'one',''));
});
