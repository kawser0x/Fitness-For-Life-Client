import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { registerHooks } from 'node:module';

// Use both production route handlers with a local booking API and a fake Stripe session.
const stripeModule = `
  let session;
  export const stripe = {checkout:{sessions:{
    async create(input) {
      session = {...input, payment_intent:'pi_test', payment_status:'paid'};
      return {url:'https://checkout.example.org/session'};
    },
    async retrieve(id) {
      if (id !== 'cs_test' || !session) throw Error('Missing test session');
      return session;
    }
  }}};
  export function returnURL() {
    return session.success_url.replace('{CHECKOUT_SESSION_ID}','cs_test');
  }
`;
const substitutes = new Map([
  ['next/server','export const NextResponse = Response'],
  ['next/headers','export const headers = () => new Headers({origin:"https://example.org"})'],
  ['../../../lib/stripe',stripeModule],
  ['../../../../lib/stripe',stripeModule],
]);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!substitutes.has(name)) return next(name,context);
    return {shortCircuit:true,url:'data:text/javascript,' + encodeURIComponent(substitutes.get(name))};
  },
});
const { POST } = await import('../src/app/api/checkout_sessions/route.js');
const { GET } = await import('../src/app/api/checkout_sessions/success/route.js');
const { returnURL } = await import('../../../lib/stripe');
hooks.deregister();

test('checkout metadata survives the return redirect and reaches the booking API', async t => {
  const requests = [];
  const api = createServer(async (req,res) => {
    let body = '';
    for await (const part of req) body += part;
    requests.push([req.method,req.url,JSON.parse(body)]);
    res.writeHead(201).end('{}');
  });
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  const previous = process.env.NEXT_PUBLIC_BACKEND_URL;
  process.env.NEXT_PUBLIC_BACKEND_URL = 'http://127.0.0.1:'+api.address().port;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_BACKEND_URL;
    else process.env.NEXT_PUBLIC_BACKEND_URL = previous;
    return new Promise(resolve=>api.close(resolve));
  });
  const input = {classId:'flow',className:'Morning Flow',userEmail:'lee+class@example.org',
    price:15.25,trainerName:'Sam',classSchedule:'Sunday',image:'class.png'};
  const checkout = await POST(new Request('https://example.org/api/checkout_sessions',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input),
  }));
  assert.equal(checkout.status,303);
  assert.equal(requests.length,0);
  const response = await GET(new Request(returnURL()));
  assert.equal(response.status,303);
  assert.equal(response.headers.get('location'),'https://example.org/dashboard/user/booked-classes');
  assert.deepEqual(requests,[['POST','/api/user/bookings',{...input,transactionId:'pi_test'}]]);
});

test('return without a session does not contact the booking API',async t=>{
  const calls = t.mock.method(globalThis,'fetch',async()=>Response.json({}));
  const response = await GET(new Request('https://example.org/api/checkout_sessions/success'));
  assert.equal(response.status,303);
  assert.equal(calls.mock.callCount(),0);
});
