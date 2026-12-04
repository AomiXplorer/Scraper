import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';

// Local Redis/Lua fixture only. No live invoice, bank transfer, production account or key.
const child=spawn(process.env.PYTHON||'python3',[new URL('./fixtures/billing-redis.py',import.meta.url).pathname],{stdio:['ignore','pipe','pipe']});
let pythonError='';child.stderr.on('data',data=>pythonError+=data);
const port=await Promise.race([once(child.stdout,'data').then(([data])=>Number(String(data).trim())),once(child,'exit').then(()=>{throw new Error('Install scripts/fixtures/requirements-billing.txt: '+pythonError);})]);
assert(port);
process.env.UPSTASH_REDIS_REST_URL=`http://127.0.0.1:${port}`;process.env.UPSTASH_REDIS_REST_TOKEN='local-fixture';
process.env.ADMIN_SESSION_SECRET='local-test-session-secret-at-least-32';
process.env.FELIXPEDIA_API_KEY='local-gateway-fixture-secret';process.env.FELIXPEDIA_BASE_URL='https://gateway.fixture.test';
const nativeFetch=globalThis.fetch,nativeLookup=dns.lookup;
const {redis}=await import('../lib/redis.ts');
const {createOrder,checkOrder,cancelOrder,publicOrder,ownedOrder,reconcileAccountBilling}=await import('../lib/billing/service.ts');
const {users,apiKeys,endpointRules,usage}=await import('../lib/accounts/store.ts');
const {authorizeApiRequest,quotaHeaders}=await import('../lib/accounts/access.ts');
const {BILLING_PLANS}=await import('../lib/billing/plans.ts');
const {orderKey}=await import('../lib/billing/store.ts');
const {normalizeInvoice,invoiceExpiry,invoiceQr,invoiceInteger}=await import('../lib/billing/invoice.ts');
let sequence=0,requests=[],mode='normal',states=new Map();
const readUser=id=>users.findById(id);
async function user(role='free') { const value={id:crypto.randomUUID(),username:'fixture',username_lower:'fixture',email:'fixture@example.test',email_lower:'fixture@example.test',password_hash:'fixture',role,status:'active',quota_limit:100,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),last_login_at:null};await redis('SET',`scr:user:${value.id}`,JSON.stringify(value));return value; }
async function due(order){const value=JSON.parse(await redis('GET',orderKey(order.id)));value.next_check_at=0;await redis('SET',orderKey(order.id),JSON.stringify(value));}
async function pay(order){states.set(order.deposit_id,'success');await due(order);return checkOrder(order.user_id,order.id);}
async function authorize(secret,endpoint='free-fixture') { return authorizeApiRequest(new Request('https://example.test/api/v1/fixture',{headers:{'x-api-key':secret}}),endpoint); }
try{
 dns.lookup=async()=>[{address:'93.184.216.34',family:4}];
 globalThis.fetch=async(input,init)=>{
  const url=new URL(String(input));
  if(url.hostname==='127.0.0.1'&&url.port===String(port))return nativeFetch(input,init);
  assert.equal(url.origin,'https://gateway.fixture.test','No live gateway traffic permitted');
  const action=url.pathname.split('/').at(-1),payload=JSON.parse(init.body);requests.push({action,payload,headers:init.headers,redirect:init.redirect});
  assert.equal(init.headers['x-api-key'],'local-gateway-fixture-secret');assert.equal(init.redirect,'manual');
  if(mode==='auth-error')return Response.json({error:'local-gateway-fixture-secret'},{status:401});
  if(mode==='redirect')return new Response(null,{status:302,headers:{location:'https://other.fixture.test/steal'}});
  if(action==='create'){
   const id=mode==='duplicate-id'?'FPduplicate':`FP${++sequence}`;states.set(id,'pending');
   return Response.json({success:true,deposit:{id,amount:mode==='wrong-amount'?1:payload.amount,fee:0,total_payment:payload.amount,qr_image:mode==='missing-qr'?'unrecognized-qr':'https://qr.fixture.test/qris.png',status:'pending',expired_at:mode==='missing-expiry'?undefined:Date.now()+1800000}});
  }
  if(action==='cancel'){
   if(states.get(payload.deposit_id)!=='pending')return Response.json({success:false},{status:400});
   states.set(payload.deposit_id,'cancelled');return Response.json({success:true});
  }
  return Response.json({success:true,status:states.get(payload.deposit_id)});
 };
 const expires=Date.now()+3600000;
 const deposit={id:'FP-format',amount:'5000',fee:'0',total_payment:'5000.00',status:'pending',qr_image:'/qris.png',expired_at:expires};
 const normalized=normalizeInvoice(deposit,5000);assert.equal(normalized.expired_at,new Date(expires).toISOString());assert.equal(normalized.qr_image,'https://gateway.fixture.test/qris.png');
 for(const value of [expires,String(expires),new Date(expires).toISOString()])assert.equal(invoiceExpiry(value),new Date(expires).toISOString());
 assert.equal(invoiceExpiry(Math.floor(expires/1000)),new Date(Math.floor(expires/1000)*1000).toISOString());assert.equal(invoiceExpiry('invalid'),undefined);
 assert.equal(invoiceInteger(true),undefined);assert.equal(invoiceInteger('5.000'),undefined);assert.equal(invoiceInteger('5000.00'),5000);
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6jS8AAAAASUVORK5CYII=';
 assert.equal(invoiceQr(png),'data:image/png;base64,'+png);assert.equal(invoiceQr(' data:image/png;base64,\n'+png+'\n '),'data:image/png;base64,'+png);
 assert.equal(invoiceQr('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),undefined);assert.equal(invoiceQr('javascript:alert(1)'),undefined);
 assert.throws(()=>normalizeInvoice({...deposit,amount:'1'},5000),error=>error.code==='GATEWAY_INVALID_RESPONSE');
 assert.equal(normalizeInvoice({...deposit,fee:undefined},5000).fee,0);
 await redis('FLUSHDB');
 await endpointRules.set({endpoint_id:'premium-fixture',enabled:true,access:'premium',daily_limit:50,updated_at:new Date().toISOString(),updated_by:'fixture'});
 const owner=await user();let order=await createOrder(owner.id,'starter');
 assert.equal(order.amount,5000);assert.equal(order.status,'pending');assert.equal((await readUser(owner.id)).role,'free');
 assert.equal((await createOrder(owner.id,'lifetime')).id,order.id);assert.equal(requests.filter(r=>r.action==='create').length,1,'No duplicate invoice');
 await assert.rejects(createOrder(owner.id,'nonexistent'),error=>error.status===400);
 await assert.rejects(ownedOrder((await user()).id,order.id),error=>error.status===404);
 await due(order);await checkOrder(owner.id,order.id);assert.equal((await readUser(owner.id)).role,'free');
 await due(order);states.set(order.deposit_id,'success');const checksBefore=requests.filter(r=>r.action==='status').length;
 await Promise.all(Array.from({length:12},()=>checkOrder(owner.id,order.id)));
 order=await ownedOrder(owner.id,order.id);assert.equal(order.status,'paid');assert.equal(requests.filter(r=>r.action==='status').length,checksBefore+1);
 assert.equal((await redis('SMEMBERS',`scr:keys:user:${owner.id}`)).length,1,'One settlement, one key');
 const receipt=await publicOrder(order),paidUser=await readUser(owner.id);
 assert.equal(paidUser.role,'premium');assert.equal(paidUser.billing.request_limit,5000);assert(paidUser.billing.managed_role);
 assert.match(receipt.key,/^aomix_[a-z0-9]{16}$/);assert.equal(receipt.key.length,22);assert(!order.key_cipher.includes(receipt.key));assert(!JSON.stringify(receipt).includes(process.env.FELIXPEDIA_API_KEY));
 assert(Math.abs(Date.parse(receipt.package_expires_at)-Date.now()-30*86400000)<10000);
 const first=await authorize(receipt.key,'premium-fixture');assert.equal(first.quota.period,'package');assert.equal(first.quota.used,1);assert.equal(first.quota.limit,5000);
 assert.equal((await usage.peek(owner.id,100,Date.now()+86400000)).used,1,'No daily reset for package');
 const free=await apiKeys.create({userId:owner.id,name:'Extra key',type:'free'});assert.equal((await authorize(free.secret,'premium-fixture')).quota.used,2,'Free keys share paid role and quota');
 await redis('SET',`scr:billing:usage:${order.id}`,'4999');const results=await Promise.allSettled([authorize(receipt.key),authorize(free.secret)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.code,'PACKAGE_QUOTA_EXCEEDED');assert.equal(await redis('GET',`scr:billing:usage:${order.id}`),'5000');
 const countBefore=requests.length;await checkOrder(owner.id,order.id);assert.equal(requests.length,countBefore,'Paid retries never contact gateway');
 console.log('ok: fixed prices, owner isolation, pending stays Free, concurrent settlement issues one encrypted key, account-wide total quota');
 const old=JSON.parse(await redis('GET',`scr:user:${owner.id}`));old.billing.expires_at=new Date(Date.now()-1000).toISOString();await redis('SET',`scr:user:${owner.id}`,JSON.stringify(old));await apiKeys.update(receipt.key_id,{expires_at:old.billing.expires_at});
 assert.equal((await readUser(owner.id)).role,'free');assert.equal((await publicOrder(order)).key,null);await assert.rejects(authorize(receipt.key),error=>error.status===410);await assert.rejects(authorize(free.secret,'premium-fixture'),error=>error.status===403);assert.equal((await authorize(free.secret)).quota.limit,100);
 await apiKeys.regenerate(receipt.key_id);assert.equal((await publicOrder(order)).key,null,'A rotated secret is not returned again');
 for(const plan of BILLING_PLANS.slice(1)){
  const account=await user();const invoice=await createOrder(account.id,plan.id);const settled=await pay(invoice);const record=await readUser(account.id);const pub=await publicOrder(settled);
  assert.equal(record.role,'premium');assert.equal(record.billing.request_limit,plan.request_limit);assert.equal(Boolean(record.billing.expires_at),plan.days!==null);assert(pub.key);
  const grant=await authorize(pub.key);assert.equal(grant.quota.limit,plan.request_limit);if(plan.days===null)assert(!('x-quota-reset' in quotaHeaders(grant.quota)));
  await assert.rejects(createOrder(account.id,'starter'),error=>error.code==='PACKAGE_ACTIVE');
 }
 console.log('ok: all four plans, 30-day expiry, Lifetime, unlimited quota, expired role/key and safe key rotation');
 for(const state of ['expired','cancelled','canceled','unknown']){
  const account=await user();const invoice=await createOrder(account.id,'reguler');states.set(invoice.deposit_id,state);await due(invoice);
  if(state==='unknown')await assert.rejects(checkOrder(account.id,invoice.id));
  else assert.equal((await checkOrder(account.id,invoice.id)).status,state==='expired'?'expired':'cancelled');
  assert.equal((await readUser(account.id)).role,'free');assert.equal((await apiKeys.listForUser(account.id)).length,0);
  if(state!=='unknown')assert.equal((await createOrder(account.id,'starter')).status,'pending','A final invoice never blocks the next checkout');
 }
 const cancelUser=await user();let invoice=await createOrder(cancelUser.id,'bulanan');assert.equal((await cancelOrder(cancelUser.id,invoice.id)).status,'cancelled');assert.equal((await readUser(cancelUser.id)).role,'free');
 invoice=await createOrder(cancelUser.id,'starter');states.set(invoice.deposit_id,'success');assert.equal((await cancelOrder(cancelUser.id,invoice.id)).status,'paid','Payment wins cancellation race');await due(invoice);assert.equal((await checkOrder(cancelUser.id,invoice.id)).status,'paid');
 const staleUser=await user();const staleInvoice=await createOrder(staleUser.id,'starter');states.set(staleInvoice.deposit_id,'canceled');
 assert.equal((await cancelOrder(staleUser.id,staleInvoice.id)).status,'cancelled','A deposit closed in the gateway dashboard still releases the account');
 assert.equal((await createOrder(staleUser.id,'starter')).status,'pending');
 const blocked=await user();const disabled=await createOrder(blocked.id,'lifetime');await users.update(blocked.id,{status:'disabled'});states.set(disabled.deposit_id,'success');await due(disabled);await assert.rejects(checkOrder(blocked.id,disabled.id),error=>error.code==='ACTIVATION_PENDING');assert.equal((await apiKeys.listForUser(blocked.id)).length,0);
 await users.update(blocked.id,{status:'active'});await due(disabled);await checkOrder(blocked.id,disabled.id);assert.equal((await readUser(blocked.id)).role,'premium');
 console.log('ok: expired/unknown statuses never activate; cancellation race, disabled account and recovery');
 for(const bad of ['auth-error','wrong-amount','redirect']){
  const account=await user();mode=bad;const before=requests.length;await assert.rejects(createOrder(account.id,'starter'));assert.equal((await readUser(account.id)).role,'free');assert.equal((await apiKeys.listForUser(account.id)).length,0);if(bad==='redirect')assert.equal(requests.length,before+1);
 }
 mode='normal';const concurrent=await user('user');const pending=await createOrder(concurrent.id,'starter');states.set(pending.deposit_id,'success');await due(pending);
 await Promise.all([users.update(concurrent.id,{last_login_at:new Date().toISOString()}),checkOrder(concurrent.id,pending.id)]);assert.equal((await readUser(concurrent.id)).billing.order_id,pending.id);assert.equal((await readUser(concurrent.id)).billing.managed_role,true);
 await users.update(concurrent.id,{role:'premium'});let manual=JSON.parse(await redis('GET',`scr:user:${concurrent.id}`));manual.billing.expires_at=new Date(Date.now()-1).toISOString();await redis('SET',`scr:user:${concurrent.id}`,JSON.stringify(manual));assert.equal((await readUser(concurrent.id)).role,'premium','Manual admin grant is preserved');
 const recovery=await user();const recoveredOrder=await createOrder(recovery.id,'reguler');states.set(recoveredOrder.deposit_id,'success');await due(recoveredOrder);assert.equal(await reconcileAccountBilling(await readUser(recovery.id)),true);assert.equal((await readUser(recovery.id)).role,'premium');
 const firstApi=await user();const firstKey=await apiKeys.create({userId:firstApi.id,name:'Existing Free',type:'free'});const firstOrder=await createOrder(firstApi.id,'starter');states.set(firstOrder.deposit_id,'success');await due(firstOrder);const firstGrant=await authorize(firstKey.secret,'premium-fixture');assert.equal(firstGrant.quota.period,'package');assert.equal(firstGrant.quota.used,1);
 mode='duplicate-id';const original=await user();const duplicateInvoice=await createOrder(original.id,'starter');const impostor=await user();await assert.rejects(createOrder(impostor.id,'lifetime'));assert.equal((await readUser(impostor.id)).role,'free');await pay(duplicateInvoice);assert.equal((await readUser(original.id)).billing.order_id,duplicateInvoice.id);mode='normal';
 for(const format of ['missing-qr','missing-expiry']){
  mode=format;const account=await user();const invoice=await createOrder(account.id,'starter');const before=requests.filter(r=>r.action==='create').length;
  assert.equal(invoice.status,'pending');assert.equal((await createOrder(account.id,'starter')).id,invoice.id);assert.equal(requests.filter(r=>r.action==='create').length,before);assert(invoice.gateway_invoice.id);assert.equal((await readUser(account.id)).role,'free');
  const pub=await publicOrder(invoice);assert.equal(pub.deposit_reference,invoice.deposit_id);if(format==='missing-qr')assert.equal(pub.qr_image,null);else {assert(pub.qr_image);assert.equal(pub.expired_at,null);}
  assert.equal((await pay(invoice)).status,'paid');
 }
 mode='normal';
 console.log('ok: Unix milliseconds/seconds/ISO dates, numeric strings and base64 QR; missing display fields retain the same pending invoice');
 console.log('ok: source failures fail closed; login updates preserve payment; legacy/manual roles and return-to-account recovery');
 console.log('Billing tests passed with local Redis/Lua and mocked gateway. No live deposit or payment created.');
}finally{globalThis.fetch=nativeFetch;dns.lookup=nativeLookup;child.kill();}
