// A Node --import fixture: no request to a real API, email service or media host.
import dns from 'node:dns/promises';
const lookup=dns.lookup.bind(dns),nativeFetch=globalThis.fetch;
dns.lookup=async(host,...args)=>String(host).endsWith('.fixture.test')?[{address:'93.184.216.34',family:4}]:lookup(host,...args);
globalThis.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
 if(!url.hostname.endsWith('.fixture.test'))return nativeFetch(input,init);
 if(url.pathname.includes('/canvas/'))return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXhQAAAAASUVORK5CYII=','base64'),{headers:{'content-type':'image/png'}});
 const fields=init?.body?JSON.parse(init.body):Object.fromEntries(url.searchParams);
 if(Object.values(fields).includes('html-source'))return new Response('<html>Fixture upstream page</html>',{headers:{'content-type':'text/html'}});
 if(Object.values(fields).includes('source-error'))return Response.json({status:false,error:'Fixture source failure'});
 const payload={fixture:true,query:fields.query??fields.text??fields.q??'',method:init?.method??'GET'};
 return Response.json(url.hostname.startsWith('sanka')?{status:true,result:payload}:{status:true,data:payload});
};
