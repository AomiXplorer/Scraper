import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openSync} from 'node:fs';

// Only an isolated Redis/Lua fixture and local production build. Never a live account or payment.
const fixture=spawn(process.env.PYTHON||'python3',[new URL('./fixtures/billing-redis.py',import.meta.url).pathname],{stdio:['ignore','pipe','pipe']});
let pyError='';fixture.stderr.on('data',data=>pyError+=data);
const port=await Promise.race([once(fixture.stdout,'data').then(([data])=>Number(String(data).trim())),once(fixture,'exit').then(()=>{throw Error('Install fixture requirements: '+pyError)})]);
const base='http://127.0.0.1:3121';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3121'],{env:{...process.env,UPSTASH_REDIS_REST_URL:`http://127.0.0.1:${port}`,UPSTASH_REDIS_REST_TOKEN:'local-fixture',ADMIN_SESSION_SECRET:'isolated-key-policy-fixture-secret',TURNSTILE_SECRET:'isolated-key-docs-fixture',NEXT_PUBLIC_TURNSTILE_SITE_KEY:'',ADMIN_EMAILS:'owner@example.test',ADMIN_USERNAME:'',ADMIN_PASSWORD:'',NEXT_PUBLIC_SITE_URL:base},stdio:['ignore',openSync('/tmp/aomi-key-policy-server.log','w'),openSync('/tmp/aomi-key-policy-errors.log','w')]});
process.on('exit',()=>{fixture.kill();server.kill()});
const redis=async(...command)=>(await (await fetch(`http://127.0.0.1:${port}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(command)})).json()).result;
async function request(path,{method='GET',body,cookie,headers={}}={}) {
 const response=await fetch(base+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 const text=await response.text();let data;try{data=JSON.parse(text)}catch{data=text}
 const session=response.headers.getSetCookie().find(value=>value.startsWith('aomi_session='))?.split(';')[0];
 return {status:response.status,data,cookie:session||cookie};
}
async function register(username,email=`${username}@example.test`) {
 const response=await request('/api/auth/register',{method:'POST',body:{username,email,password:'FixturePassword123'}});
 assert.equal(response.status,201,JSON.stringify(response.data));assert(response.cookie);return response;
}
try {
 for(let i=0;i<80;i++){try{await fetch(base);break}catch{await new Promise(r=>setTimeout(r,250))}}
 const a=await register('firstfixture');
 assert.match(a.data.key,/^aomix_[a-z0-9]{16}$/);assert.equal(a.data.record.user_id,a.data.user.id);assert.equal(a.data.record.name,'API key');
 const me=await request('/api/auth/me',{cookie:a.cookie});assert.equal(me.data.keys.length,1);assert.equal(me.data.keys[0].id,a.data.record.id);assert.equal(me.data.keys[0].key_hash,undefined);
 assert.equal((await request('/api/account/keys',{method:'POST',cookie:a.cookie,body:{customKey:'FreeNo'}})).status,403);
 assert.equal((await request(`/api/account/keys/${a.data.record.id}`,{method:'POST',cookie:a.cookie,body:{customKey:'FreeNo'}})).status,403);
 const extra=await request('/api/account/keys',{method:'POST',cookie:a.cookie,body:{}});assert.equal(extra.status,201);assert.match(extra.data.key,/^aomix_/);
 const row=JSON.parse(await redis('GET',`scr:user:${a.data.user.id}`));await redis('SET',`scr:user:${row.id}`,JSON.stringify({...row,role:'premium'}));
 const custom=await request('/api/account/keys',{method:'POST',cookie:a.cookie,body:{customKey:'Vierraachans'}});assert.equal(custom.status,201,JSON.stringify(custom.data));assert.equal(custom.data.key,'Vierraachans');
 const short=await request('/api/account/keys',{method:'POST',cookie:a.cookie,body:{customKey:'Vi'}});assert.equal(short.status,201);assert.equal(short.data.key,'Vi');
 const call=await request('/api/v1/primbon/artinama?apikey='+encodeURIComponent(custom.data.key));assert.equal(call.status,400);assert.equal(call.data.error.code,'VALIDATION_ERROR');assert(!JSON.stringify(call.data.error).includes('apikey'),'auth query is stripped before endpoint validation');
 const override=await request('/api/v1/primbon/artinama?apikey='+custom.data.key,{headers:{'x-api-key':'wrong'}});assert.equal(override.status,401,'header auth has precedence over query auth');
 const b=await register('secondfixture');
 assert.equal((await request(`/api/account/keys/${custom.data.record.id}`,{method:'POST',cookie:b.cookie,body:{customKey:'notmine'}})).status,404);
 const before=JSON.parse(await redis('GET',`scr:key:${custom.data.record.id}`));
 const changed=await request(`/api/account/keys/${custom.data.record.id}`,{method:'POST',cookie:a.cookie,body:{customKey:'Q'}});assert.equal(changed.status,200);assert.equal(changed.data.key,'Q');assert.equal(changed.data.record.type,before.type);assert.equal(changed.data.record.expires_at,before.expires_at);
 assert.equal((await request('/api/v1/primbon/artinama?apikey=Vierraachans')).status,401);
 assert.equal((await request('/api/v1/primbon/artinama?apikey=Q')).status,400);
 const duplicate=await request('/api/account/keys',{method:'POST',cookie:a.cookie,body:{customKey:'Vi'}});assert.equal(duplicate.status,409);assert.equal(duplicate.data.code,'KEY_TAKEN');
 const owner=await register('ownerfixture','owner@example.test');assert.equal(owner.data.user.role,'admin');
 const adminKey=await request('/api/admin/keys',{method:'POST',cookie:owner.cookie,body:{userId:'owner',customKey:'AdminX',type:'premium',expiresIn:'lifetime'}});assert.equal(adminKey.status,201,JSON.stringify(adminKey.data));assert.equal(adminKey.data.key,'AdminX');
 console.log('HTTP key policy passed: Free signup auto-issues key; no name required; role enforcement; full exact/short custom keys; owner-only rotation; uniqueness; legacy/header/query auth; query stripped before validation; admin generator. No production data or payment touched.');
 if(process.env.KEY_UI_TEST_MODULE) await (await import(process.env.KEY_UI_TEST_MODULE)).run({base,redis,request});
} finally {server.kill();fixture.kill();}
