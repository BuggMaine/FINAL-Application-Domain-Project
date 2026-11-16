// End-to-end check of POST /api/orders against a RUNNING server (npm run dev in another terminal).
// It places test orders and cancellations, so it refuses to run when /api/health says email is "real"
// (SMTP_HOST set), unless you add --real (that would email the shop). Use the development setup
// (empty SMTP_HOST). Nothing is saved anywhere.
require('dotenv').config({ quiet: true });
const { getCatalog } = require('../src/services/catalogFile');

const BASE = `http://localhost:${process.env.PORT || 4000}`;
let passed = 0;
let failed = 0;

function check(ok, label) {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
  ok ? passed++ : failed++;
}

async function post(body, route = '/api/orders') {
  const res = await fetch(`${BASE}${route}`, {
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
  // This script places orders and cancellations. Against real email that would mail the shop.
  if (health.email === 'real' && !process.argv.includes('--real')) {
    console.log('Smoke test needs test email mode (SMTP_HOST empty) so it does not send real emails.');
    process.exit(1);
  }
  check(health.status === 'ok', 'GET /api/health');
  check(health.email === 'test' || health.email === 'real', `health reports email mode (${health.email})`);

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
  check(Array.isArray(o.standing_orders) && o.standing_orders.length === 0, 'normal order returns standing_orders: []');

  // ---- Standing orders ("also order every next issue of this series") ----
  console.log('4. Standing orders');
  const issue = catalog.find((c) => c.series && !c.series.isFinal && c.price !== null);
  const sameSeries = catalog.find((c) => c.sku !== issue.sku && c.series && c.series.seriesKey === issue.series.seriesKey && c.series.issue === issue.series.issue);
  const trade = catalog.find((c) => !c.series && /\b(TP|HC)\b/.test(c.title));
  const final = catalog.find((c) => c.series && c.series.isFinal);

  r = await post({ email, items: [{ id: issue.sku, quantity: 1, standingOrder: 'yes' }] });
  check(r.status === 400 && /true or false/.test(r.json.error), 'standingOrder that is not a boolean rejected');
  r = await post({ email, items: [{ id: trade.sku, quantity: 1, standingOrder: true }] });
  check(r.status === 400 && /not part of a numbered series/.test(r.json.error), `standing order on a trade rejected ("${r.json && r.json.error}")`);
  r = await post({ email, items: [{ id: final.sku, quantity: 1, standingOrder: true }] });
  check(r.status === 400 && /last issue/.test(r.json.error), `standing order on a final issue rejected ("${r.json && r.json.error}")`);

  const lines = [
    { id: priced.sku, quantity: 1 }, // a normal item in the same order
    { id: issue.sku, quantity: 1, standingOrder: true, seriesTitle: 'FAKE', startsWithIssue: 999 }, // browser series data ignored
  ];
  if (sameSeries) lines.push({ id: sameSeries.sku, quantity: 1, standingOrder: true }); // another cover: merged
  r = await post({ email, name: 'Smoke Tester', items: lines });
  check(r.status === 201, 'order with a standing order accepted (201)');
  const so = (r.json && r.json.standing_orders) || [];
  check(so.length === 1, `one standing order per series${sameSeries ? ' (two covers merged)' : ''}`);
  check(
    so[0] && so[0].series_key === issue.series.seriesKey && so[0].series_title === issue.series.seriesTitle,
    `series comes from the catalog (${so[0] && so[0].series_title})`
  );
  check(so[0] && so[0].starts_with_issue === issue.series.nextIssue, `starts with the next issue (#${so[0] && so[0].starts_with_issue})`);
  check(r.json && r.json.items.length === lines.length, 'the comics with a standing order are still ordered now');

  // ---- Cancelling standing orders (emails only, nothing stored) ----
  console.log('5. Cancel standing orders');
  const CANCEL = '/api/standing-orders/cancel';
  const one = { seriesKey: 'VOID RIVALS', seriesTitle: 'VOID RIVALS' };
  r = await post({ series: [one] }, CANCEL);
  check(r.status === 400 && /email/i.test(r.json.error), 'missing email rejected');
  r = await post({ email, series: [] }, CANCEL);
  check(r.status === 400, 'empty list rejected');
  r = await post({ email, series: Array.from({ length: 21 }, (_, i) => ({ seriesKey: `S${i}`, seriesTitle: `S${i}` })) }, CANCEL);
  check(r.status === 400 && /20/.test(r.json.error), 'more than 20 rejected');
  r = await post({ email, series: [{ seriesKey: 42, seriesTitle: 'X' }] }, CANCEL);
  check(r.status === 400, 'non-string seriesKey rejected');
  r = await post({ email, series: [{ seriesKey: 'X'.repeat(121), seriesTitle: 'X' }] }, CANCEL);
  check(r.status === 400, 'series key over 120 characters rejected');

  r = await post(
    {
      email: '  Smoke-Test@Example.com ',
      name: 'Smoke Tester',
      series: [
        one,
        { seriesKey: 'void  rivals', seriesTitle: 'Void Rivals' }, // same series: merged
        { seriesKey: 'SIGHT', seriesTitle: 'SIGHT\r\nINJECTED LINE' }, // line breaks removed
      ],
    },
    CANCEL
  );
  check(r.status === 201, 'cancellation accepted (201)');
  const c = r.json || {};
  check(/^DN-C-\d{6}-[A-Z2-9]{4}$/.test(c.reference || ''), `reference looks right (${c.reference})`);
  check(typeof c.receipt_sent === 'boolean', `receipt_sent reported (${c.receipt_sent})`);
  check(Array.isArray(c.cancelled) && c.cancelled.length === 2, 'duplicate series merged (2 cancelled)');
  check(c.cancelled && c.cancelled[1] && c.cancelled[1].series_title === 'SIGHT INJECTED LINE', 'line breaks removed from the title');
  check(!JSON.stringify(c).includes('smoke-test@example.com'), 'response does not echo the email back');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Smoke test crashed (is the server running?):', err.message);
  process.exit(1);
});
