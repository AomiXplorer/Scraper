import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
process.env.KRYZEN_BASE_URL='https://kryzen.fixture.test/v1';
process.env.KRYZEN_API_KEY='fixture-server-secret';
const {KRYZEN_MODELS}=await import('../lib/rest-api/kryzen-models.ts');
const {ENDPOINTS}=await import('../lib/rest-api/catalog.ts');
const {publicEndpoint}=await import('../lib/rest-api/public-catalog.ts');
const {resolveProvider}=await import('../lib/rest-api/server/services/provider-resolver.ts');
const {runKryzen}=await import('../lib/rest-api/server/providers/kryzen.ts');
const {withRestRequest}=await import('../lib/rest-api/network.ts');
const {validateParams}=await import('../lib/rest-api/validation.ts');
const {openApiDocument}=await import('../lib/rest-api/openapi.ts');
const originalFetch=globalThis.fetch,originalLookup=dns.lookup;
const endpoints=ENDPOINTS.filter(e=>e.kryzenModel);
const opts={method:'POST',requested:undefined,pathLabel:'fixture',startedAt:Date.now()};
let requests=[],mode='success',sourceStatus=200;
try{
 dns.lookup=async()=>[{address:'93.184.216.34',family:4}];
 globalThis.fetch=async(url,init)=>{
  requests.push({url:String(url),...init});
  assert.equal(new URL(url).hostname,'kryzen.fixture.test','Never use another AI source');
  if(mode==='wait')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true}));
  if(mode==='html')return new Response('<html>error</html>');
  if(mode==='redirect')return new Response(null,{status:302,headers:{location:'https://other.fixture.test/steal'}});
  if(mode==='empty')return Response.json({choices:[{message:{content:''}}]});
  if(mode==='error')return Response.json({error:{message:'fixture-server-secret should never be exposed'}},{status:sourceStatus});
  return Response.json({model:'source-reported-name',choices:[{message:{content:'AOMI_OK'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15,private:'omitted'}});
 };
 assert.equal(endpoints.length,4);
 const docs=openApiDocument('https://example.test');
 for(const endpoint of endpoints){
  assert.equal(endpoint.category,'ai');assert(docs.paths[publicEndpoint(endpoint).path].get);assert(docs.paths[publicEndpoint(endpoint).path].post);
  assert(!JSON.stringify(publicEndpoint(endpoint)).includes(process.env.KRYZEN_API_KEY));
  const values={prompt:'Halo',system:'Jawab singkat',max_tokens:'512',temperature:'0'};
  assert.deepEqual(Object.keys(validateParams(endpoint,new URLSearchParams(values)).errors),[]);
  const result=await resolveProvider(endpoint,values,opts);
  assert.equal(result.kind,'success');assert.equal(result.provider,'kryzen');assert.equal(result.data.model,endpoint.kryzenModel);assert.equal(result.data.text,'AOMI_OK');assert.equal(result.data.response_model,'source-reported-name');
  const request=requests.at(-1),body=JSON.parse(request.body);
  assert.equal(body.model,endpoint.kryzenModel);assert.equal(body.stream,false);assert.equal(body.temperature,0);assert.equal(body.max_tokens,512);
  assert.deepEqual(body.messages,[{role:'system',content:'Jawab singkat'},{role:'user',content:'Halo'}]);
  assert.equal(request.headers.authorization,'Bearer fixture-server-secret');assert.equal(request.redirect,'manual');assert.equal(request.method,'POST');assert(!('private' in result.data.usage));
 }
 const endpoint=endpoints[0];
 assert(!endpoints.some(e=>e.kryzenModel.startsWith('lb/')||e.kryzenModel==='exp/ergo-1.0:free'));
 for(const values of [{prompt:''},{prompt:'   '},{prompt:'x',max_tokens:'0'},{prompt:'x',max_tokens:'999999'},{prompt:'x',temperature:'3'},{prompt:'x',system:'x'.repeat(2001)}])assert.equal((await resolveProvider(endpoint,values,opts)).status,400);
 assert.equal((await resolveProvider(endpoint,{prompt:'x'},{...opts,requested:'sanka'})).status,503);
 mode='error';for(const status of [401,403,404,429,500,503]){
  sourceStatus=status;const result=await resolveProvider(endpoint,{prompt:'x'},opts);assert.equal(result.kind,'error');assert.equal(result.status,status===429?429:status===404?503:502);assert(!JSON.stringify(result).includes('fixture-server-secret'));
 }
 for(const value of ['html','empty','redirect']){mode=value;const count=requests.length;assert.equal((await resolveProvider(endpoint,{prompt:'x'},opts)).kind,'error');assert.equal(requests.length,count+1);}
 mode='success';delete process.env.KRYZEN_API_KEY;assert.equal(publicEndpoint(endpoint).configured,false);assert.equal((await resolveProvider(endpoint,{prompt:'x'},opts)).status,503);process.env.KRYZEN_API_KEY='fixture-server-secret';assert.equal(publicEndpoint(endpoint).configured,true);
 const before=requests.length;assert.equal((await runKryzen('unverified-model',{prompt:'x'},{...opts,timeoutMs:50})).status,503);assert.equal(requests.length,before);
 mode='wait';assert.equal((await runKryzen(endpoint.kryzenModel,{prompt:'x'},{...opts,timeoutMs:15})).status,504);
 const abort=new AbortController();const pending=withRestRequest(abort.signal,()=>runKryzen(endpoint.kryzenModel,{prompt:'x'},{...opts,timeoutMs:1000}));setTimeout(()=>abort.abort(),10);assert.equal((await pending).kind,'error');
 console.log('Kryzen AI checks passed: 4 model mappings, GET/POST docs, fixed allowlist, secret isolation, validation, source errors, redirect refusal, timeouts and cancellation.');
}finally{globalThis.fetch=originalFetch;dns.lookup=originalLookup;delete process.env.KRYZEN_API_KEY;}
