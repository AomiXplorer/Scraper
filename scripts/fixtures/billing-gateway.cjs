// Test preload: mocked gateway only. Refuse to run with a real gateway configuration.
if (process.env.FELIXPEDIA_BASE_URL !== 'https://gateway.fixture.test') throw new Error('Billing fixture requires its isolated gateway URL');
const dns = require('node:dns/promises');
const originalLookup = dns.lookup;
dns.lookup = async (host, ...args) => host.endsWith('.fixture.test') ? [{ address: '93.184.216.34', family: 4 }] : originalLookup(host, ...args);
const nativeFetch = global.fetch;
async function redis(command) {
  const response = await nativeFetch(process.env.UPSTASH_REDIS_REST_URL, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(command)});
  return (await response.json()).result;
}
global.fetch = async (input, init) => {
  const url = new URL(String(input));
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return nativeFetch(input, init);
  if (url.hostname === 'primary.fixture.test') return Response.json({status:true,data:{fixture:true}});
  if (url.origin !== 'https://gateway.fixture.test') throw new Error('External network is disabled in the billing test');
  const action = url.pathname.split('/').at(-1), payload = JSON.parse(init.body);
  if (action === 'create') {
    const id = 'FPfixture' + require('node:crypto').randomBytes(8).toString('hex');
    await redis(['SET','billing-fixture:status:'+id,'pending']);
    return Response.json({success:true,deposit:{id,amount:payload.amount,fee:0,total_payment:payload.amount,qr_image:'https://qr.fixture.test/payment.png',status:'pending',expired_at:new Date(Date.now()+1800000).toISOString()}});
  }
  const status = await redis(['GET','billing-fixture:status:'+payload.deposit_id]);
  if (action === 'cancel') {
    if (status !== 'pending') return Response.json({success:false},{status:400});
    await redis(['SET','billing-fixture:status:'+payload.deposit_id,'cancelled']);return Response.json({success:true});
  }
  return Response.json({success:true,status});
};
