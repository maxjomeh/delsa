import {createCipheriv,randomBytes} from 'node:crypto';
export function validateDigifyCredentials(body){
 if(!body||Object.keys(body).some(k=>!['username','password'].includes(k)))return null;
 const username=typeof body.username==='string'?body.username.trim():'';
 const password=typeof body.password==='string'?body.password:'';
 if(!username||username.length>255||!password||password.length>500)return null;
 return {username,password};
}
export function sealDigifyCredentials(value,accountId,secret){
 const key=Buffer.from(secret??'','base64');
 if(key.length!==32||!accountId)throw new Error('Encryption unavailable');
 const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('delsa:apu:digify:v1:'+accountId));
 const body=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return ['v1',...([iv,cipher.getAuthTag(),body].map(v=>v.toString('base64url')))].join('.');
}
