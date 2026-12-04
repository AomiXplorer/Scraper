import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
process.env.TURNSTILE_SECRET='fixture-only-docs-secret';
const {proxy,config}=await import('../proxy.ts');
const {createDocsSession,DOCS_COOKIE,DOCS_SESSION_SECONDS}=await import('../lib/verification.ts');
const {protectedDocsPath,docsReturnPath}=await import('../lib/docs-access.ts');
assert.deepEqual(config.matcher,['/docs/:path*']);
const request=(path,cookie,headers={})=>new NextRequest('https://vierraapi.my.id'+path,{headers:{...headers,...(cookie?{cookie:`${DOCS_COOKIE}=${cookie}`}:{})}});
for(const path of ['/docs','/docs/rest/ai-kryzen-deepseek-ml','/docs/authentication','/docs/integration/javascript','/docs?category=ai&q=deepseek']){
 assert(protectedDocsPath(new URL('https://example.test'+path).pathname));
 const result=proxy(request(path));const rewrite=new URL(result.headers.get('x-middleware-rewrite'));
 assert.equal(rewrite.pathname,'/verify-docs');assert.equal(result.headers.get('x-middleware-request-x-aomi-docs-return'),path);assert.match(result.headers.get('cache-control'),/no-store/);
 // Prefetch and RSC requests have the exact same policy as full page requests.
 for(const headers of [{rsc:'1'},{'next-router-prefetch':'1'},{'x-middleware-prefetch':'1'},{'next-router-state-tree':'fixture',rsc:'1'}])assert(proxy(request(path,undefined,headers)).headers.has('x-middleware-rewrite'));
}
for(const path of ['/','/docs/pricing','/docs/pricing/','/docs/pricing/anything','/api/v1/d/twitter','/api/verification/docs','/api/billing/orders','/api/auth/me','/api/openapi','/api/index','/anilist/v1/home','/mangadex/v1/latest','/_next/static/a.js','/verify-docs','/scraper','/dashboard']){
 assert.equal(protectedDocsPath(path),false,path);assert.equal(proxy(request(path)).headers.get('x-middleware-next'),'1',path);
}
const valid=createDocsSession();assert.equal(proxy(request('/docs',valid)).headers.get('x-middleware-next'),'1');
for(const cookie of [valid+'x','forged',createDocsSession(Date.now()-(DOCS_SESSION_SECONDS+2)*1000)])assert(proxy(request('/docs',cookie)).headers.has('x-middleware-rewrite'));
for(const value of [undefined,'https://evil.test','//evil.test','/api/v1/d/twitter','/docs/../api/index','/docs/%2e%2e/api/index','/docs/pricing','/docs\\evil','/docs\nother'])assert.equal(docsReturnPath(value),'/docs');
assert.equal(docsReturnPath('/docs?category=ai&q=hello%20world'),'/docs?category=ai&q=hello%20world');assert.equal(docsReturnPath('/docs/rest/ai-gemini'),'/docs/rest/ai-gemini');
console.log('Docs access checks passed: HTML/RSC/prefetch require signed unexpired verification; pricing, API, billing, scraper and landing routes never require it; return URLs remain inside Docs.');
