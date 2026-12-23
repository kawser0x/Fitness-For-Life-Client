import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Exercise the real route with in-memory substitutes. No Stripe account or HTTP calls.
const mocks = new Map([
  ['next/server', 'export const NextResponse = Response'],
  ['next/headers', 'export const headers = () => new Headers({origin:"https://example.org"})'],
  ['../../../lib/stripe', `
    export const sessions = [];
    export const stripe = {checkout:{sessions:{create(options) {
      sessions.push(options);
      return {url:'https://example.org/checkout'};
    }}}};
  `],
]);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (!mocks.has(name)) return next(name, context);
    return {shortCircuit:true, url:'data:text/javascript,' + encodeURIComponent(mocks.get(name))};
  },
});
const { POST } = await import('../src/app/api/checkout_sessions/route.js');
const { sessions } = await import('../../../lib/stripe');
hooks.deregister();

for (const format of ['json', 'form']) {
  test(format + ' checkout passes cents and class metadata to the hosted session', async () => {
    const data = {classId:'yoga', className:'Yoga', price:'12.50', userEmail:'person@example.org'};
    const body = format === 'form' ? new URLSearchParams(data) : JSON.stringify(data);
    const response = await POST(new Request('https://example.org/api/checkout_sessions', {
      method:'POST', body, headers:format === 'form' ? {} : {'content-type':'application/json'},
    }));
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), 'https://example.org/checkout');
    const options = sessions.at(-1);
    assert.equal(options.line_items[0].price_data.unit_amount, 1250);
    assert.equal(options.metadata.classId, data.classId);
    assert.equal(new URL(options.success_url).searchParams.get('userEmail'), data.userEmail);
  });
}
