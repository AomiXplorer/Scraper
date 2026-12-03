import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import dns from 'node:dns/promises';
import { loadModuleFromSource, createContext } from '../lib/scraper/sandbox.ts';
import { buildInput } from '../lib/runner.ts';
import { createGuardedFetch } from '../lib/net/guard.ts';

const context = (fetch = async () => Response.json({ ok: true })) => ({ fetch, signal: new AbortController().signal, log() {}, text: async () => '', json: async () => ({}) });
const mod = await loadModuleFromSource({ label: 'sample-client (2).mjs', source: `#!/usr/bin/env node
export async function search(query, {page = 1, enabled = true} = {}) { return {query, page, enabled}; }
export const getHome = async () => ({ready: true});
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) { throw new Error('CLI executed'); }
` });
assert.equal(mod.format, 'node-client'); assert.equal(mod.meta.slug, 'sample');
assert.deepEqual(mod.endpoints.map(e => e.path), ['/search', '/home']);
const spec = mod.endpoints.find(e => e.id === 'search');
const input = buildInput(spec, {}, new URLSearchParams('query=anime&page=2&enabled=false'));
assert.deepEqual(JSON.parse(JSON.stringify(await mod.handlers.search(context(), input))), { query: 'anime', page: 2, enabled: false });
assert.throws(() => buildInput(spec, {}, new URLSearchParams()), /required/);
assert.equal((await mod.handlers.search(context(), {query:'a'})).page, 1);
assert.equal((await mod.handlers.search(context(), {query:'a'})).enabled, true);
assert.equal((await mod.handlers.search(context(), {query:'a', page:'3'})).page, 3);
console.log('ok: Node ESM, shebang, disabled CLI, inferred required/optional parameters, numeric and boolean defaults');

const object = await loadModuleFromSource({label:'object.js',source:`export default { prefix: 'owner', async search(q, {page=1}={}) { return {q, page, prefix:this.prefix}; } };`});
assert.equal((await object.handlers.search(context(),{q:'hi'})).prefix,'owner');
const alias = await loadModuleFromSource({label:'alias.js',source:`const text = 'export const untouched = 1;'; async function find(q) { return {q,text}; } export { find as search };`});
assert.equal((await alias.handlers.search(context(),{q:'x'})).text,'export const untouched = 1;');
const cjs = await loadModuleFromSource({label:'common.cjs',source:`const axios=require('axios'); module.exports={async search(q){ const {data}=await axios.get('https://example.com/search',{params:{q}}); return data; }}; if(require.main===module){throw Error('CLI');}`});
const data = await cjs.handlers.search(context(async url => Response.json({url:String(url)})), {q:'hello world'});
assert.equal(new URL(data.url).searchParams.get('q'),'hello world');
console.log('ok: default object methods preserve this, export aliases, source strings, CommonJS and guarded axios');

const concurrent = await loadModuleFromSource({label:'concurrency.mjs',source:`export async function search(q){await new Promise(resolve=>setTimeout(resolve,5));const response=await fetch('https://example.com/'+q);return response.json();}`});
const answers = await Promise.all(['one','two'].map(q => concurrent.handlers.search(context(async () => Response.json({q})),{q})));
assert.deepEqual(answers.map(a=>a.q),['one','two']);
await assert.rejects(loadModuleFromSource({label:'bad.mjs',source:`import fs from 'node:fs'; export async function home(){return fs.readFileSync('/etc/passwd');}`}),/tidak didukung/);
await assert.rejects(loadModuleFromSource({label:'partial.mjs',source:`export const meta={slug:'broken'};export async function home(){return 1;}`}),/meta needs/);
const native = await loadModuleFromSource({label:'native.mjs',source:`const info={name:'Native',slug:'native',version:'v1'};const routes=[{id:'home',path:'/home'}];const funcs={async home(){return {ok:true};}};export {info as meta,routes as endpoints,funcs as handlers};`});
assert.equal(native.format,'platform');assert.equal((await native.handlers.home(context(),{})).ok,true);
const privateAxios = await loadModuleFromSource({label:'private.cjs',source:`const axios=require('axios');module.exports={async home(){return axios.get('http://127.0.0.1/');}};`});
await assert.rejects(privateAxios.handlers.home(createContext({signal:new AbortController().signal,label:'test'}),{}),/not routable/);
console.log('ok: concurrent calls keep separate fetch contexts; unsupported imports and incomplete contracts rejected');

const originalFetch=globalThis.fetch, originalLookup=dns.lookup;
try {
  dns.lookup=async()=>[{address:'93.184.216.34',family:4}];
  let n=0;
  globalThis.fetch=async()=>++n===1?new Response(null,{status:302,headers:{location:'/final'}}):new Response('done');
  const result=await createGuardedFetch(new AbortController().signal)('https://fixture.test/start');
  assert.equal(result.url,'https://fixture.test/final');assert.equal(result.redirected,true);assert.equal(await result.text(),'done');
} finally {globalThis.fetch=originalFetch;dns.lookup=originalLookup;}
console.log('ok: guarded fetch preserves final response.url and redirect status');

if(process.argv[2]){
  const source=await readFile(process.argv[2],'utf8');
  const client=await loadModuleFromSource({source,label:'anisail-client (2).mjs'});
  assert.equal(client.meta.slug,'anisail');assert.equal(client.endpoints.length,8);
  assert.deepEqual(client.endpoints.map(e=>e.id),['home','recent','search','genres','genre','catalog','title','episode']);
  const html=`<html><title>Demo - AnimeSail</title><h1>Demo</h1><article><a href="/anime/demo/">Demo Anime</a><h2>Demo Anime</h2><img src="/cover.jpg"><p>Demo synopsis</p><a href="/demo-episode-1/">Episode 1</a><a href="/genres/action/">Action 3</a><select name="mirror"><option>Server 1080p</option></select></article></html>`;
  let calls=0;
  const ctx=context(async url=>{calls++;const result=new Response(html);Object.defineProperty(result,'url',{value:String(url)});return result;});
  const values={home:{},recent:{type:'anime',page:'1'},search:{query:'demo',page:'1'},genres:{},genre:{slug:'action',page:'1'},catalog:{letter:'D'},title:{slug:'demo'},episode:{slug:'demo-episode-1'}};
  for(const endpoint of client.endpoints){
    const input=buildInput(endpoint,{},new URLSearchParams(values[endpoint.id]));
    const result=await client.handlers[endpoint.id](ctx,input);
    assert(result&&typeof result==='object',endpoint.id);
    if(endpoint.id==='search')assert.equal(result.items[0].title,'Demo Anime');
    if(endpoint.id==='episode')assert.equal(result.servers[0].quality,'1080p');
    console.log('ok: attached Anisail client /'+endpoint.id);
  }
  assert(calls>=10);
}
console.log('scraper upload compatibility checks passed');
