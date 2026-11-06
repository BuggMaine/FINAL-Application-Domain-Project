// End-to-end check of POST /api/orders against a RUNNING server (npm run dev in another terminal).
// It places real test orders, so with SMTP_HOST set it emails STORE_EMAIL. Use the development
// setup (empty SMTP_HOST) when you run it. Nothing is saved anywhere.
require('dotenv').config({ quiet: true });
const { getCatalog } = require('../src/services/catalogFile');

const BASE = `http://localhost:${process.env.PORT || 4000}`;
let passed = 0;
let failed = 0;

function check(ok, label) {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
  ok ? passed++ : failed++;
}

async function post(body) {
  const res = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

(async () => {
  const catalog = [...getCatalog().values()];
  const priced = catalog.find((c) => c.price !== null);
  const pi = catalog.find((c) => c.price === null);
  const email = 'smoke-test@example.com';

  console.log('1. Health');
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
  check(health.status === 'ok', 'GET /api/health');

  console.log('2. Validation');
  let r = await post({ email: 'not-an-email', items: [{ id: priced.sku, quantity: 1 }] });
  check(r.status === 400 && /email/i.test(r.json.error), 'bad email rejected');
  r = await post({ email: 'a,b@example.com', items: [{ id: priced.sku, quantity: 1 }] });
  check(r.status === 400, 'email with a comma rejected (would mail a second address)');
  r = await post({ email, items: [] });
  check(r.status === 400, 'empty cart rejected');
  r = await post({ email, items: [{ id: priced.sku, quantity: 0 }] });
  check(r.status === 400, 'quantity 0 rejected');
  r = await post({ email, items: [{ id: priced.sku, quantity: 1.5 }] });
  check(r.status === 400, 'fractional quantity rejected');
  r = await post({ email, items: [{ id: priced.sku, quantity: 60 }, { id: priced.sku, quantity: 60 }] });
  check(r.status === 400, 'more than 99 of one item (after merging) rejected');
  r = await post({ email, items: [{ id: 'NOT-A-SKU', quantity: 1 }] });
  check(r.status === 400 && /NOT-A-SKU/.test(r.json.error), 'unknown SKU rejected by name');
  r = await post('{ not json');
  check(r.status === 400, 'invalid JSON rejected');
  r = await fetch(`${BASE}/api/auth/login`, { method: 'POST' });
  check(r.status === 404, 'there is no login route (no accounts)');

  console.log('3. A real order');
  r = await post({
    email: '  Smoke-Test@Example.com ',
    name: 'Smoke Tester',
    items: [
      { id: priced.sku, quantity: 2, price: 0.01, title: 'FAKE' }, // price/title from the browser must be ignored
      { id: priced.sku, quantity: 1 }, // same SKU again: merged
      { id: pi.sku, quantity: 1 },
    ],
  });
  check(r.status === 201, 'order accepted (201)');
  const o = r.json || {};
  check(/^DN-\d{6}-[A-Z2-9]{4}$/.test(o.reference || ''), `reference looks right (${o.reference})`);
  const line = (o.items || []).find((i) => i.id === priced.sku);
  check(line && line.quantity === 3, 'repeated SKU merged: quantity 3');
  check(line && line.unit_price === priced.price && line.title === priced.title, 'price and title come from the CSV, not the browser');
  const piLine = (o.items || []).find((i) => i.id === pi.sku);
  check(piLine && piLine.unit_price === null, 'PI item has price null');
  check(o.total === Math.round(priced.price * 300) / 100, `total counts priced items only (${o.total})`);
  check(typeof o.receipt_sent === 'boolean', `receipt_sent reported (${o.receipt_sent})`);
  check(!JSON.stringify(o).includes('smoke-test@example.com'), 'response does not echo the email back');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Smoke test crashed (is the server running?):', err.message);
  process.exit(1);
});
