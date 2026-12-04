import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import {createRequire} from 'node:module';

// Offline fixtures only: never contact a downloader, create an account or spend a user's quota.
process.env.UPSTREAM_BASE_URL='https://primary.fixture.test';
process.env.SANKA_BASE_URL='https://sanka.fixture.test';
process.env.SANKA_API_KEY=process.argv.includes('--no-sanka')?'':'fixture-only';
const require=createRequire(import.meta.url);
const axios=require("axios");
let outsideCalls=0;
axios.defaults.adapter=async config=>{outsideCalls++;return {data:'{"outside":true}',status:200,statusText:'OK',headers:{},config};};
const modules=['tiktok/snaptik','tiktok/ssstik','tiktok/tiktokio','tiktok/tikdownloader','twitter/direct','twitter/tweeload','twitter/tvd','twitter/savetwt','instagram/direct','instagram/indown','instagram/snapsave','soundcloud/klickaud','spotify/spotidown','spotify/soundloaders','spotify/spotmate','spotify/spotisaver','douyin/direct','facebook/snapsave','rednote/direct','resolver/gdrive','youtube/ytmp3','youtube/ytmp3gg','pinterest/direct','pinterest/pindown','terabox/sechno'];
let attempts=[],winner=modules[0],failAll=false;
for(const name of modules){
 const mod=require('@coflyn/scrapr/lib/'+name);
 mod.scrape=async(...args)=>{attempts.push({name,args});return !failAll&&name===winner?{status:true,result:{downloads:[{url:'https://media.fixture.test/file'}]}}:{status:false,result:null};};
}
const {ENDPOINTS}=await import('../lib/rest-api/catalog.ts');
const {resolveProvider}=await import('../lib/rest-api/server/services/provider-resolver.ts');
const {scrapeFallback}=await import('../lib/rest-api/server/scrapr-fallback.ts');
const {hasScraperFallback}=await import('../lib/rest-api/scraper-support.ts');
const {withScraperTransport}=await import('../lib/rest-api/server/scrapr-transport.ts');
const {withRestRequest}=await import('../lib/rest-api/network.ts');
const {createGuardedFetch}=await import('../lib/net/guard.ts');
const originalFetch=globalThis.fetch,originalLookup=dns.lookup,originalNow=Date.now;
let upstreamMode='failure',requests=[],clock=0;
const json=(body,status=200)=>Response.json(body,{status});
const ep=path=>{const value=ENDPOINTS.find(e=>e.upstreamPath===path);assert(value,path);return value;};
async function resolve(path,url,requested){attempts=[];requests=[];return resolveProvider(ep(path),{url},{method:'GET',requested,pathLabel:path,startedAt:Date.now()});}
try{
 dns.lookup=async()=>[{address:'93.184.216.34',family:4}];
 globalThis.fetch=async(input,init)=>{
  const url=new URL(String(input)); requests.push({url,signal:init?.signal});
  assert(['primary.fixture.test','sanka.fixture.test'].includes(url.hostname),'No real network: '+url);
  if(upstreamMode==='slow')clock+=url.hostname==='primary.fixture.test'?6000:10000;
  if(upstreamMode==='success')return json({status:true,data:{source:'upstream'},result:{source:'upstream'}});
  if(upstreamMode==='html')return new Response('<html>unavailable</html>',{headers:{'content-type':'text/html'}});
  if(upstreamMode==='null')return json(null);
  if(upstreamMode==='empty')return json({status:true,data:null,result:null});
  if(upstreamMode==='mixed')return json({status:false},url.pathname.endsWith('/tiktok')?503:400);
  if(upstreamMode==='false')return json({status:false});
  return json({status:false,error:'Fixture unavailable'},typeof upstreamMode==='number'?upstreamMode:503);
 };
 const cases=[
  ['/api/d/tiktok','https://www.tiktok.com/@fixture/video/1',modules.slice(0,4)],
  ['/api/d/twitter','https://x.com/fixture/status/1',modules.slice(4,8)],
  ['/api/d/igram','https://www.instagram.com/p/fixture/',modules.slice(8,11)],
  ['/api/d/soundcloud','https://soundcloud.com/fixture/track',[modules[11]]],
  ['/api/d/spotify','https://open.spotify.com/track/fixture',modules.slice(12,16)],
  ['/api/d/douyin','https://www.douyin.com/video/1',[modules[16]]],
  ['/api/d/facebook','https://www.facebook.com/watch?v=1',[modules[17]]],
  ['/api/d/rednote','https://www.xiaohongshu.com/explore/fixture',[modules[18]]],
  ['/api/d/gdrive','https://drive.google.com/file/d/fixture/view',[modules[19]]],
  ['/api/d/ytmp3','https://youtu.be/fixture',modules.slice(20,22)],
  ['/api/d/ytmp4','https://www.youtube.com/watch?v=fixture',modules.slice(20,22)],
  ['/api/d/pinterest','https://www.pinterest.com/pin/123/',modules.slice(22,24)],
  ['/api/d/terabox','https://terabox.com/s/fixture',[modules[24]]],
 ];
 for(const [path,url,chain] of cases){
  winner=chain.at(-1);const result=await resolve(path,url);
  assert.equal(result.kind,'success',path+JSON.stringify(result));assert.equal(result.provider,'scrapr',path);
  assert.deepEqual(attempts.map(a=>a.name),chain,path);
  if(path.includes('ytmp'))assert.deepEqual(attempts.map(a=>a.args[1]),[path.endsWith('3')?'mp3':'mp4',{format:path.endsWith('3')?'mp3':'mp4'}]);
 }
 console.log('ok: all 25 Node providers, ordered chains, Sanka-only routes and YouTube formats');
 for(const [path,source] of [['/api/d/tiktok/v2',0],['/api/d/fastdl',2],['/api/d/sssinstagram',2],['/api/d/spotifyv2',4],['/api/d/savefrom',1],['/api/d/ssstwiter',0]]){
  const [,url,chain]=cases[source];winner=chain[0];const result=await resolve(path,url);assert.equal(result.provider,'scrapr',path);assert.equal(attempts[0].name,winner);
 }
 winner=modules[0];const tiktok=cases[0][1];
 for(const mode of [401,403,404,429,500,503,'html','false','null','empty','mixed']){upstreamMode=mode;assert.equal((await resolve('/api/d/tiktok',tiktok)).provider,'scrapr',String(mode));}
 upstreamMode='success';assert.equal((await resolve('/api/d/tiktok',tiktok)).provider,'primary');assert.equal(attempts.length,0);
 for(const status of [400,422]){upstreamMode=status;const result=await resolve('/api/d/tiktok',tiktok);assert.equal(result.status,status);assert.equal(attempts.length,0);}
 upstreamMode='failure';const explicit=await resolve('/api/d/tiktok',tiktok,'sanka');assert.equal(explicit.kind,'error');assert.equal(attempts.length,0);
 failAll=true;assert.equal((await resolve('/api/d/tiktok',tiktok)).kind,'error');failAll=false;
 for(const url of ['http://127.0.0.1/a','https://tiktok.com.evil.test/a','https://user:pass@tiktok.com/a','https://instagram.com/p/a']){assert.equal(hasScraperFallback('/api/d/tiktok',{url}),false);assert.equal(await scrapeFallback('/api/d/tiktok',{url}),null);}
 const stopped=new AbortController();stopped.abort();attempts=[];await withRestRequest(stopped.signal,()=>scrapeFallback('/api/d/tiktok',{url:tiktok}));assert.equal(attempts.length,0);
 upstreamMode='slow';Date.now=()=>originalNow()+clock;const budgeted=await resolve('/api/d/tiktok',tiktok);assert.equal(budgeted.provider,'scrapr');assert(clock<=28000);Date.now=originalNow;
 console.log('ok: aliases, source failures, reserved fallback budget, invalid input, explicit provider and cancellation');
 // The real scoped Axios transport is tested independently of provider result fixtures.
 let cancelled=false;
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  if(url.pathname==='/redirect')return new Response(null,{status:302,headers:{location:'http://127.0.0.1/private'}});
  if(url.pathname==='/oversize')return new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(7*1024*1024));},cancel(){cancelled=true;}}));
  if(url.pathname==='/sse')return new Response('event: ready\ndata: {"download_url":"https://media.fixture.test/a"}\n',{headers:{'content-type':'text/event-stream'}});
  return json({ok:true});
 };
 const signal=new AbortController().signal;
 assert.equal((await axios.get('https://outside.fixture.test/json')).data.outside,true);assert.equal(outsideCalls,1);
 await withScraperTransport(signal,async()=>{
  const client=axios.create();assert.equal((await client.get('https://transport.fixture.test/json')).data.ok,true);
  const raw=await client.get('https://transport.fixture.test/json',{responseType:'arraybuffer'});assert(Buffer.isBuffer(raw.data));
  const sse=await client.get('https://transport.fixture.test/sse',{responseType:'stream'});let content='';for await(const chunk of sse.data)content+=chunk;assert(content.includes('event: ready'));
  const manual=await client.get('https://transport.fixture.test/redirect',{maxRedirects:0,validateStatus:()=>true});assert.equal(manual.status,302);
  await assert.rejects(client.get('https://transport.fixture.test/redirect'),/not routable/);
  await assert.rejects(client.get('https://transport.fixture.test/oversize'),/larger than/);assert(cancelled);
  const oversized=await client.get('https://transport.fixture.test/oversize',{responseType:'stream'});await assert.rejects(async()=>{for await(const _ of oversized.data){}},/larger than/);
 });
 await assert.rejects(withScraperTransport(stopped.signal,()=>axios.get('https://transport.fixture.test/json')));
 const controller=new AbortController();let didAbort=false;
 globalThis.fetch=(_url,init)=>new Promise((_,reject)=>{init.signal.addEventListener('abort',()=>{didAbort=true;reject(init.signal.reason);},{once:true});});
 const pending=withScraperTransport(controller.signal,()=>axios.get('https://transport.fixture.test/wait'));
 await new Promise(r=>setTimeout(r,10));controller.abort();await assert.rejects(pending);assert(didAbort);
 // Cookies from providers must remain arrays, as native Axios expects.
 globalThis.fetch=async()=>{const response=json({ok:true});response.headers.append('set-cookie','session=one; Path=/');response.headers.append('set-cookie','token=two; Path=/');return response;};
 await withScraperTransport(signal,async()=>{const response=await axios.get('https://transport.fixture.test/cookies');assert.equal(response.headers['set-cookie'].length,2);});
 const bounded=createGuardedFetch(signal,{stream:true,maxBytes:1});await assert.rejects(async()=>{await (await bounded('https://transport.fixture.test/bytes')).text();},/larger than/);
 console.log('ok: scoped Axios JSON/binary/SSE, manual redirects, SSRF protection, byte cap, cookies and abort');
}finally{globalThis.fetch=originalFetch;dns.lookup=originalLookup;Date.now=originalNow;}
console.log('Downloader fallback checks passed'+(process.argv.includes('--no-sanka')?' without Sanka credentials':''));
