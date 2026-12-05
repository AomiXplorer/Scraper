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

try {
 assert.equal(KEY_PREFIX, 'aomix_');
 const generated = generateKeySecret();
 assert.match(generated.secret, /^aomix_[a-z0-9]{16}$/);
 assert.equal(generated.hash, hashSecret(generated.secret));
 assert.equal(new Set(Array.from({length:500}, () => generateKeySecret().secret)).size, 500);
 for (const secret of ['x', 'Vi', 'Vierraachans', 'admin', 'aomix_bot', 'aomi_sk_LEGACY', 'A-._~!@#$%^&*()+?:/=', 'x'.repeat(128)]) {
   assert.deepEqual(customKeyBody(secret), {ok:true, body:secret});
 }
 for (const secret of ['', 'a b', ' leading', 'trailing ', 'line\nnext', 'a'.repeat(129), '雪']) assert.equal(customKeyBody(secret).ok, false);
 const now = new Date().toISOString();
 const user = {id:crypto.randomUUID(), username:'keyfixture', username_lower:'keyfixture', email:'fixture@example.test', email_lower:'fixture@example.test', password_hash:'x', role:'premium', status:'active', quota_limit:100, created_at:now, updated_at:now, last_login_at:null};
 await redis('SET', `scr:user:${user.id}`, JSON.stringify(user));
 const auto = await apiKeys.create({userId:user.id, type:'free'});
 assert.match(auto.secret, /^aomix_[a-z0-9]{16}$/);
 const custom = await apiKeys.create({userId:user.id, type:'free', customKey:'Vierraachans'});
 assert.equal(custom.secret, 'Vierraachans');
 assert.equal(custom.record.name, 'API key');
 assert.equal((await apiKeys.byHash(hashSecret(custom.secret))).id, custom.record.id);
 assert(!viewKey(custom.record).masked.includes(custom.secret));
 assert.equal(viewKey(custom.record).key_hash, undefined);
 const short = await apiKeys.create({userId:user.id, type:'free', customKey:'x'});
 assert.equal(short.secret, 'x'); assert.equal(short.record.prefix, '');
 for (const [headers, query] of [[{'x-api-key':custom.secret},''],[{authorization:`Bearer ${custom.secret}`},''],[{},'?apikey='+encodeURIComponent(custom.secret)]]) {
   const grant = await authorizeApiRequest(new Request('https://example.test/api/v1/fixture'+query,{headers}), 'free-fixture');
   assert.equal(grant.userId, user.id);
 }
 await assert.rejects(authorizeApiRequest(new Request('https://example.test/api/v1/fixture?apikey=vierraachans'), 'free-fixture'), e=>e.code==='INVALID_API_KEY');
 await assert.rejects(apiKeys.create({userId:user.id,type:'free',customKey:'Vierraachans'}), e=>e.code==='KEY_TAKEN');
 const contenders = await Promise.allSettled(Array.from({length:8},()=>apiKeys.create({userId:user.id,type:'free',customKey:'race'})));
 assert.equal(contenders.filter(r=>r.status==='fulfilled').length,1,'exactly one concurrent claim wins');
 for(const r of contenders.filter(r=>r.status==='rejected')) assert.equal(r.reason.code,'KEY_TAKEN');
 const winner = contenders.find(r=>r.status==='fulfilled').value;
 assert.equal((await apiKeys.byHash(hashSecret('race'))).id,winner.record.id);
 await assert.rejects(apiKeys.regenerate(custom.record.id,'race'),e=>e.code==='KEY_TAKEN');
 assert.equal((await apiKeys.byHash(hashSecret(custom.secret))).id,custom.record.id,'failed rotation preserves old secret');
 const changed = await apiKeys.regenerate(custom.record.id,'Vi');
 assert.equal(changed.secret,'Vi'); assert.equal(changed.record.type,custom.record.type);assert.equal(changed.record.expires_at,custom.record.expires_at);
 assert.equal(await apiKeys.byHash(hashSecret(custom.secret)),null);
 assert.equal((await apiKeys.byHash(hashSecret('Vi'))).id,custom.record.id);
 await apiKeys.revoke(short.record.id);
 await assert.rejects(apiKeys.regenerate(short.record.id,'new'),e=>e.code==='KEY_REVOKED');
 const rotated = await apiKeys.regenerate(auto.record.id);
 assert.match(rotated.secret,/^aomix_[a-z0-9]{16}$/);
 assert.equal(await apiKeys.byHash(hashSecret(auto.secret)),null);
 console.log('Keys passed: Free prefix, exact case-sensitive 1–128 character custom secrets, symbols, header/query auth, atomic concurrent uniqueness, owned rotation preserving entitlement, revocation, and masked views. Local Redis fixture only.');
} finally { child.kill(); }
