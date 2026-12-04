import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import crypto from 'node:crypto';

// Local Redis/Lua fixture only. No production account, key or network call.
const child=spawn(process.env.PYTHON||'python3',[new URL('./fixtures/billing-redis.py',import.meta.url).pathname],{stdio:['ignore','pipe','pipe']});
let pythonError='';child.stderr.on('data',data=>pythonError+=data);
const port=await Promise.race([once(child.stdout,'data').then(([data])=>Number(String(data).trim())),once(child,'exit').then(()=>{throw new Error('Install scripts/fixtures/requirements-billing.txt: '+pythonError);})]);
assert(port);
process.env.UPSTASH_REDIS_REST_URL=`http://127.0.0.1:${port}`;
process.env.UPSTASH_REDIS_REST_TOKEN='local-fixture';
process.env.ADMIN_SESSION_SECRET='local-test-session-secret-at-least-32';

const {redis}=await import('../lib/redis.ts');
const {KEY_PREFIX,KEY_BODY_LENGTH,KEY_MIN_BODY,KEY_MAX_BODY,randomKeyBody,customKeyBody,formatKeySecret}=await import('../lib/accounts/key-format.ts');
const {generateKeySecret,hashSecret,apiKeys}=await import('../lib/accounts/store.ts');
const {authorizeApiRequest}=await import('../lib/accounts/access.ts');
const {viewKey}=await import('../lib/accounts/types.ts');

try{
 // ---------------------------------------------------------------- format
 assert.equal(KEY_PREFIX,'aomix_');
 const generated=generateKeySecret();
 assert.match(generated.secret,/^aomix_[a-z0-9]{16}$/,'generated key is aomix_ + 16 base36 characters');
 assert.equal(generated.secret.length,22,'generated key stays short');
 assert.equal(generated.hash,hashSecret(generated.secret),'stored hash is sha256 of the secret');
 assert.equal(generated.prefix,generated.secret.slice(0,12),'prefix is the display head');
 assert.equal(formatKeySecret('abc12345'),'aomix_abc12345');
 assert.match(randomKeyBody(),/^[a-z0-9]{16}$/);

 // 82 bits of entropy means collisions are never the failure mode, but the
 // generator must still never repeat itself in practice.
 const seen=new Set(Array.from({length:500},()=>generateKeySecret().secret));
 assert.equal(seen.size,500,'generated keys never repeat');
 const chars=new Set([...seen].join(''));
 assert(chars.size>30,`alphabet coverage ${chars.size}`);

 // ---------------------------------------------------------- custom input
 const accepted=[
  ['aomix_botku123','botku123'],
  ['botku123','botku123'],
  ['aomi_sk_botku123','botku123'],
  ['AOMIX_Botku123','botku123'],
  ['  aomix_botku123  ','botku123'],
  ['aomix_my-bot_01','my-bot_01'],
 ];
 for(const [input,body] of accepted){const result=customKeyBody(input);assert(result.ok,`accepts ${input}`);assert.equal(result.body,body,`normalizes ${input}`);}
 for(const input of ['','aomix_','aomix_ab','short','aomix_has space','aomix_-leading','aomix_trailing-','aomix_ok!','aomix_'+'a'.repeat(KEY_MAX_BODY+1),'aomix_admin','aomix_owner','aomix_api']){
  const result=customKeyBody(input);assert.equal(result.ok,false,`rejects ${input}`);assert(typeof result.message==='string'&&result.message.length>0);
 }
 assert.equal(customKeyBody('aomix_'+'a'.repeat(KEY_MAX_BODY)).ok,true,'max length body is allowed');
 assert.equal(customKeyBody('aomix_'+'a'.repeat(KEY_MIN_BODY)).ok,true,'min length body is allowed');
 console.log(`ok: ${KEY_PREFIX} format, short generated keys, unbiased alphabet, custom input normalization and rejection`);

 // ----------------------------------------------------------------- store
 const now=new Date().toISOString();
 const user={id:crypto.randomUUID(),username:'keyfixture',username_lower:'keyfixture',email:'keyfixture@example.test',email_lower:'keyfixture@example.test',password_hash:'x',role:'premium',status:'active',quota_limit:100,created_at:now,updated_at:now,last_login_at:null};
 await redis('SET',`scr:user:${user.id}`,JSON.stringify(user));

 const auto=await apiKeys.create({userId:user.id,name:'auto',type:'free'});
 assert.match(auto.secret,/^aomix_[a-z0-9]{16}$/,'store issues a generated key');
 assert.equal(auto.record.prefix,auto.secret.slice(0,12));
 assert.equal((await apiKeys.byHash(hashSecret(auto.secret))).id,auto.record.id,'generated key resolves by hash');

 const custom=await apiKeys.create({userId:user.id,name:'custom',type:'free',customKey:'aomix_botku123'});
 assert.equal(custom.secret,'aomix_botku123','custom secret is kept verbatim');
 assert.equal((await apiKeys.byHash(hashSecret('aomix_botku123'))).id,custom.record.id,'custom key resolves by hash');
 assert.ok(viewKey(custom.record).masked.startsWith('aomix_botku1'),'custom key is masked with its own head');
 assert.equal(viewKey(custom.record).key_hash,undefined,'the secret hash never reaches a view');

 const bare=await apiKeys.create({userId:user.id,name:'bare',type:'free',customKey:'botku456'});
 assert.equal(bare.secret,'aomix_botku456','prefix is added when the account omits it');

 await assert.rejects(apiKeys.create({userId:user.id,name:'dup',type:'free',customKey:'aomix_botku123'}),error=>error.code==='KEY_TAKEN'&&error.status===409);
 await assert.rejects(apiKeys.create({userId:user.id,name:'dup2',type:'free',customKey:'botku123'}),error=>error.code==='KEY_TAKEN','the same body with an implicit prefix is still a duplicate');
 await assert.rejects(apiKeys.create({userId:user.id,name:'bad',type:'free',customKey:'aomix_ab'}),error=>error.code==='KEY_FORMAT'&&error.status===400);
 await assert.rejects(apiKeys.create({userId:user.id,name:'reserved',type:'free',customKey:'aomix_admin'}),error=>error.code==='KEY_FORMAT');
 assert.equal((await apiKeys.listForUser(user.id)).length,3,'rejected keys are never written');

 // A custom key must actually authorize, not just exist in the store.
 const grant=await authorizeApiRequest(new Request('https://example.test/api/v1/fixture',{headers:{'x-api-key':'aomix_botku123'}}),'free-fixture');
 assert.equal(grant.authenticated,true,'custom key authenticates');
 assert.equal(grant.userId,user.id);
 assert.equal(grant.keyPrefix,'aomix_botku1');

 // Rotation keeps the record and drops the old secret.
 const rotated=await apiKeys.regenerate(custom.record.id);
 assert.equal(rotated.record.id,custom.record.id);
 assert.match(rotated.secret,/^aomix_[a-z0-9]{16}$/,'rotation issues a generated key');
 assert.equal(await apiKeys.byHash(hashSecret('aomix_botku123')),null,'old custom secret stops resolving');
 assert.equal((await apiKeys.byHash(hashSecret(rotated.secret))).id,custom.record.id);

 // Legacy owner keys without an account still mask with the new prefix.
 assert.equal(viewKey({...custom.record,prefix:''}).masked.startsWith('aomix_'),true);
 console.log('ok: generated and custom keys coexist, duplicates and bad bodies rejected, custom keys authorize, rotation retires the old secret');
 console.log('Key format tests passed with local Redis/Lua. No production key created.');
}finally{child.kill();}
