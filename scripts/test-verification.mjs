import assert from 'node:assert/strict';
process.env.TURNSTILE_SECRET='test-secret-only';
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY='test-site-key';
process.env.TURNSTILE_HOSTNAMES='vierraapi.my.id';
const {verifyTurnstile,createDocsSession,validDocsSession,DOCS_SESSION_SECONDS}=await import('../lib/verification.ts');
const nativeFetch=globalThis.fetch;
let payload={success:true,action:'docs_access',hostname:'vierraapi.my.id'},calls=0;
globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(options.cache,'no-store');assert(options.signal);const form=new URLSearchParams(options.body);assert.equal(form.get('secret'),'test-secret-only');return Response.json(payload);};
try {
 for(const token of [undefined,null,'',{},'x'.repeat(2049)])await assert.rejects(()=>verifyTurnstile(token,'docs_access'),e=>e.status===403);
 assert.equal(calls,0);
 await verifyTurnstile('fresh-test-token','docs_access');
 for(const bad of [{success:false},{success:'true',action:'docs_access',hostname:'vierraapi.my.id'},{success:true,action:'admin_login',hostname:'vierraapi.my.id'},{success:true,action:'docs_access',hostname:'attacker.example'},{success:true,action:'docs_access'}]){payload=bad;await assert.rejects(()=>verifyTurnstile('token','docs_access'),e=>e.status===403);}
 globalThis.fetch=async()=>{throw new Error('network fixture');};await assert.rejects(()=>verifyTurnstile('token','admin_login'),e=>e.status===503);
 globalThis.fetch=async()=>new Response('invalid JSON');await assert.rejects(()=>verifyTurnstile('token','admin_login'),e=>e.status===503);
 process.env.VERCEL_ENV='production';process.env.TURNSTILE_HOSTNAMES='localhost,127.0.0.1,vierraapi.my.id';
 globalThis.fetch=async()=>Response.json({success:true,action:'docs_access',hostname:'localhost'});await assert.rejects(()=>verifyTurnstile('token','docs_access'),e=>e.status===403);
 const now=Date.now(),session=createDocsSession(now);assert(validDocsSession(session,now));assert(!validDocsSession(session,now+(DOCS_SESSION_SECONDS+1)*1000));
 for(const value of [undefined,'',session+'x',session+'.extra','9999999999999999999999.'+'a'.repeat(64),session.replace(/.$/,'z')])assert(!validDocsSession(value,now));
 const saved=process.env.TURNSTILE_SECRET;process.env.TURNSTILE_SECRET='different-key';assert(!validDocsSession(session,now));process.env.TURNSTILE_SECRET=saved;
 delete process.env.TURNSTILE_SECRET;assert(!validDocsSession(session));await assert.rejects(()=>verifyTurnstile('token','docs_access'),e=>e.status===503);
 console.log('Verification checks passed: strict tokens, action/hostname binding, fail closed, production hostname scope, signed/expired/tampered docs sessions.');
} finally {globalThis.fetch=nativeFetch;}
