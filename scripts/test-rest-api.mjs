import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import { createGuardedFetch } from '../lib/net/guard.ts';
import {readFile} from 'node:fs/promises';

process.env.UPSTREAM_BASE_URL='https://primary.fixture.test';
process.env.SANKA_BASE_URL='https://sanka.fixture.test';
process.env.SANKA_API_KEY='local-test-only';
process.env.KRYZEN_API_KEY='local-test-only';
process.env.KRYZEN_BASE_URL='https://kryzen.fixture.test/v1';
const {ENDPOINTS,CATEGORIES}=await import('../lib/rest-api/catalog.ts');
const {resolveProvider}=await import('../lib/rest-api/server/services/provider-resolver.ts');
const {findEndpoint}=await import('../lib/rest-api/server/services/registry.ts');
const {validateParams}=await import('../lib/rest-api/validation.ts');
const {assertSafeUrl}=await import('../lib/rest-api/security/url-guard.ts');
const {openApiDocument}=await import('../lib/rest-api/openapi.ts');
const snapshot=JSON.parse(await readFile(new URL('./fixtures/rest-api-source.json',import.meta.url),'utf8'));
assert.equal(new Set(ENDPOINTS.map(e=>e.id)).size,ENDPOINTS.length);
assert.equal(new Set(ENDPOINTS.map(e=>e.upstreamPath)).size,ENDPOINTS.length);
for(const expected of snapshot.endpoints){const actual=ENDPOINTS.find(e=>e.id===expected.id);assert(actual,expected.id);assert.equal(actual.upstreamPath,expected.path);assert.equal(findEndpoint(expected.path.replace(/^\/api\//,'').split('/'))?.id,expected.id);}
const openapi=openApiDocument('https://example.test');for(const endpoint of ENDPOINTS){assert(openapi.paths['/api/v1'+endpoint.upstreamPath.slice(4)]?.get);assert(openapi.paths['/api/v1'+endpoint.upstreamPath.slice(4)]?.post);assert(CATEGORIES.some(c=>c.key===endpoint.category));}
console.log('ok: all',snapshot.endpoints.length,'source endpoints retained with GET/POST OpenAPI references');

const originalFetch=globalThis.fetch,originalLookup=dns.lookup,originalTimeout=globalThis.setTimeout;
let current,mode='ok',calls=[];
const uuid='00000000-0000-4000-8000-000000000001';
const response=data=>Response.json(data);
try{
 dns.lookup=async()=>[{address:'93.184.216.34',family:4}];
 // Polling waits are shortened only inside this fixture; all fetches below are local mocks.
 globalThis.setTimeout=(fn,ms,...args)=>originalTimeout(fn,ms===3000?0:ms,...args);
 globalThis.fetch=async(input,init)=>{
  const url=new URL(String(input));calls.push({url:url.href,method:init?.method??'GET',body:init?.body});
  if(mode==='error')return response({status:false,success:false,error:'fixture failure'});
  if(mode==='binary')return new Response(new Uint8Array([137,80,78,71]),{headers:{'content-type':'image/png'}});
  if(url.hostname==='kryzen.fixture.test')return response({model:'fixture',choices:[{message:{content:'Fixture AI answer'},finish_reason:'stop'}]});
  if(url.hostname==='sanka.fixture.test')return response({status:true,result:{fixture:true}});
  if(url.hostname==='primary.fixture.test')return response({status:true,data:{fixture:true}});
  if(url.hostname==='api.mangadex.org'){
   if(url.pathname.startsWith('/at-home/'))return response({baseUrl:'https://images.fixture.test',chapter:{hash:'fixture',data:['page.jpg']}});
   if(current.mangadexOp==='manga'||current.mangadexOp==='chapter')return response({data:{id:uuid,attributes:{title:current.mangadexOp==='manga'?{en:'Fixture'}:'Fixture',chapter:'1',pages:1},relationships:[]}});
   return response({data:[],total:0});
  }
  if(url.hostname==='api.tempmail.ing'){
   if(url.pathname.includes('/generate'))return response({success:true,email:{address:'owner@fixture.test'}});
   if(url.pathname.includes('/emails/'))return response({success:true,emails:[{subject:'Alight sign in',content:'https://alightcreative.com/auth_action?oobCode=fixture'}]});
  }
  if(url.hostname==='am.kyzzz.xyz')return response({ok:true,uid:'fixture',orderId:'fixture'});
  if(url.hostname==='play.google.com')return new Response('<html><title>Fixture - Apps on Google Play</title><meta property="og:title" content="Fixture - Apps on Google Play"><a href="/store/apps/details?id=com.fixture"><img alt="Icon image Fixture" src="https://images.fixture.test/icon.jpg"><span class="ubGTjb"><span>Fixture</span></span></a></html>');
  if(url.hostname==='sfmcompile.club')return new Response('<div id="primary"><article><header><h2><a href="https://media.fixture.test/watch">Fixture</a></h2></header><video><source src="https://media.fixture.test/sample.mp4" type="video/mp4"></video></article></div>');
  throw new Error('Unexpected fixture host '+url.hostname);
 };
 const exampleErrors=[];
 for(const endpoint of ENDPOINTS){
  current=endpoint;mode='ok';
  const values=Object.fromEntries(endpoint.params.filter(p=>p.example!=='').map(p=>[p.name,p.example]));
  const checked=validateParams(endpoint,new URLSearchParams(values));
  if(Object.keys(checked.errors).length)exampleErrors.push({id:endpoint.id,errors:checked.errors});
  const outcome=await resolveProvider(endpoint,values,{method:'GET',requested:undefined,pathLabel:endpoint.upstreamPath,startedAt:Date.now()});
  assert.equal(outcome.kind,'success',endpoint.id+': '+JSON.stringify(outcome));
 }
 console.log('ok: dispatcher executes every imported feature with mock sources; no real email, account or media request');
 assert.deepEqual(exampleErrors,[]); console.log('ok: every example validates against its schema');
 current=ENDPOINTS.find(e=>e.category==='s'&&!e.sankaOnly&&!e.sanka);mode='binary';
 const binary=await resolveProvider(current,{}, {method:'GET',requested:undefined,pathLabel:'test',startedAt:Date.now()});assert.equal(binary.binary.contentType,'image/png');
 mode='error';const error=await resolveProvider(current,{}, {method:'GET',requested:undefined,pathLabel:'test',startedAt:Date.now()});assert.equal(error.kind,'error');assert(error.status>=400);
 mode='ok';current=ENDPOINTS.find(e=>e.sanka);calls=[];
 await resolveProvider(current,{query:'hello'},{method:'GET',requested:'sanka',pathLabel:'test',startedAt:Date.now()});assert(calls.every(c=>c.url.includes('sanka.fixture.test')));assert(new URL(calls[0].url).searchParams.has('apikey'));
 assert.equal(validateParams({params:[{name:'flag',type:'boolean',required:true}]},new URLSearchParams('flag=false')).values.flag,'false');
 for(const url of ['http://127.0.0.1/','http://localhost/','http://169.254.169.254/','https://user:pass@example.com/','file:///etc/passwd'])assert.equal(assertSafeUrl(url).ok,false,url);
 let cancelled=false;
 globalThis.fetch=async()=>new Response(new ReadableStream({start(control){control.enqueue(new Uint8Array(4));},cancel(){cancelled=true;}}));
 await assert.rejects(createGuardedFetch(new AbortController().signal,{maxBytes:2})('https://primary.fixture.test/stream'),/larger than/);assert.equal(cancelled,true);
 console.log('ok: binary content preserved; source errors remain errors; explicit provider, secret injection, false boolean and private URL validation passed');
}finally{globalThis.fetch=originalFetch;dns.lookup=originalLookup;globalThis.setTimeout=originalTimeout;}
console.log('REST API migration checks passed');
