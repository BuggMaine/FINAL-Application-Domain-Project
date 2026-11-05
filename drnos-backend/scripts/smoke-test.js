// End-to-end smoke test: runs the whole customer + admin flow against the RUNNING server.
//
// Usage:
//   1. start the server in another terminal:  npm run dev
//   2. run:                                    npm run test:smoke
//      (another server address: SMOKE_URL=http://localhost:5000 npm run test:smoke)
//
// The test only touches its own data: a new customer "smoke-...@example.com" and comics
// with SKUs starting with "SMOKE-". Leftovers from an earlier run are removed first
// (clean state), and everything it created is removed again at the end.
// Your real catalog, customers and orders are not changed.
require('dotenv').config({ quiet: true });
const pool = require('../src/config/db');

const BASE_URL = process.env.SMOKE_URL || `http://localhost:${process.env.PORT || 4000}`;
const RUN_ID = Date.now().toString(36).toUpperCase();
const CUSTOMER = {
  name: 'Smoke Test Customer',
  email: `smoke-${RUN_ID.toLowerCase()}@example.com`,
  password: 'smoke-secret-123',
};

let passed = 0;
let failed = 0;
const allResponseText = []; // every response body, to check that no password_hash leaks

function check(description, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS  ${description}${detail ? `  (${detail})` : ''}`);
  } else {
    failed++;
    console.log(`  FAIL  ${description}${detail ? `  (${detail})` : ''}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

// Small fetch wrapper. Returns { status, body }.
async function api(method, path, { token, json, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form; // fetch sets the multipart Content-Type itself
  }
  const res = await fetch(BASE_URL + path, { method, headers, body });
  const text = await res.text();
  allResponseText.push(text);
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

// Removes everything this test creates (also leftovers of an interrupted earlier run).
async function cleanUp() {
  const smokeCustomers = `SELECT cus_id FROM customer WHERE email LIKE 'smoke-%@example.com'`;
  const orders = await pool.query(`DELETE FROM orders WHERE cus_id IN (${smokeCustomers})`); // items cascade
  const customers = await pool.query(`DELETE FROM customer WHERE email LIKE 'smoke-%@example.com'`);
  const comics = await pool.query(`DELETE FROM catalog WHERE sku LIKE 'SMOKE-%'`);
  return `${orders.rowCount} order(s), ${customers.rowCount} customer(s), ${comics.rowCount} comic(s)`;
}

// A tiny distributor CSV (no header row): sku, issue, title, writer, artist, category,
// publisher, description, price, image tag.
function buildCsv(hiddenSku) {
  const row = (values) => values.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',');
  const img = (sku) => `<img src=%%%https://example.com/${sku}.jpg%%% alt=%%%No Image%%%>`;
  return [
    row([`SMOKE-${RUN_ID}-CSV1`, '1', 'Smoke CSV One', 'Writer', 'Artist', 'NEW COMIC', 'Smoke Press', 'Imported', '3.99', img('a')]),
    row([`SMOKE-${RUN_ID}-CSV2`, '', 'Smoke CSV Two', 'Writer', 'Artist', '', 'Smoke Press', 'Imported', 'PI', img('b')]),
    row([`SMOKE-${RUN_ID}-CSV3`, '1', '', 'Writer', 'Artist', 'Trade', 'Smoke Press', 'no title', '1.00', '']),
    row([hiddenSku, '1', 'Smoke Comic (from CSV)', 'Writer', 'Artist', 'Trade', 'Smoke Press', 'Updated by CSV', '6.50', img('c')]),
  ].join('\r\n');
}

async function main() {
  console.log(`Smoke test against ${BASE_URL}  (run ${RUN_ID})`);

  // ---- 0. Server up + clean state ----
  section('0. Server and clean state');
  try {
    const health = await api('GET', '/api/health');
    check('GET /api/health returns { status: "ok" }', health.status === 200 && health.body.status === 'ok');
  } catch (err) {
    console.log(`  FAIL  server is not reachable at ${BASE_URL}. Start it with "npm run dev" first.`);
    failed++;
    return;
  }
  console.log(`  ....  removed leftovers from earlier runs: ${await cleanUp()}`);

  // ---- 1. Customer: register + login ----
  section('1. Register and login (customer)');
  const register = await api('POST', '/api/auth/register', { json: CUSTOMER });
  check('register returns 201 with a token and role "customer"',
    register.status === 201 && !!register.body.token && register.body.user.role === 'customer',
    `status ${register.status}`);
  const duplicate = await api('POST', '/api/auth/register', { json: CUSTOMER });
  check('registering the same email again returns 409', duplicate.status === 409);
  const adminAsCustomer = await api('POST', '/api/auth/register', {
    json: { name: 'Fake Admin', email: process.env.ADMIN_EMAIL, password: 'whatever123' },
  });
  check('registering with the admin email returns 409 (nobody can become admin)', adminAsCustomer.status === 409);
  const wrongPassword = await api('POST', '/api/auth/login', { json: { email: CUSTOMER.email, password: 'wrong-password' } });
  check('login with a wrong password returns 401', wrongPassword.status === 401);
  const login = await api('POST', '/api/auth/login', {
    json: { email: CUSTOMER.email.toUpperCase(), password: CUSTOMER.password },
  });
  check('login (email in different case) returns 200 and role "customer"',
    login.status === 200 && login.body.user.role === 'customer');
  const customerToken = login.body.token;

  // ---- 2. Browse + search ----
  section('2. Browse and search the catalog (public)');
  const page1 = await api('GET', '/api/comics?limit=100');
  check('GET /api/comics returns a page of comics',
    page1.status === 200 && page1.body.data.length > 0 && page1.body.total > 0,
    `total ${page1.body.total}, ${page1.body.totalPages} pages of 100`);
  const page2 = await api('GET', '/api/comics?page=2&limit=100');
  check('page 2 starts after page 1 (no overlap)',
    page2.status === 200 && page2.body.data[0].catalog_id !== page1.body.data[0].catalog_id);
  check('public comics do not contain staff_id', !('staff_id' in page1.body.data[0]));

  const search = await api('GET', '/api/comics?search=batman');
  check('search=batman only returns titles containing "batman"',
    search.status === 200 && search.body.total > 0 &&
    search.body.data.every((c) => c.title.toLowerCase().includes('batman')),
    `${search.body.total} results`);
  const noResults = await api('GET', '/api/comics?search=zzz-no-such-comic');
  check('a search with no matches returns total 0', noResults.body.total === 0);
  const wildcard = await api('GET', '/api/comics?search=%25');
  check('search for "%" is literal (does not return everything)', wildcard.body.total < page1.body.total);

  const filters = await api('GET', '/api/filters');
  check('GET /api/filters returns publishers and categories',
    filters.status === 200 && filters.body.publishers.length > 0 && filters.body.categories.length > 0,
    `${filters.body.publishers.length} publishers, ${filters.body.categories.length} categories`);
  const publisher = filters.body.publishers[0];
  const byPublisher = await api('GET', `/api/comics?publisher=${encodeURIComponent(publisher.toLowerCase())}`);
  check(`publisher filter (case-insensitive) "${publisher}"`,
    byPublisher.body.total > 0 && byPublisher.body.data.every((c) => c.publisher === publisher));

  const authors = await api('GET', '/api/authors?search=moore');
  check('GET /api/authors?search=moore returns matching names',
    authors.status === 200 && authors.body.authors.length > 0 &&
    authors.body.authors.every((a) => a.toLowerCase().includes('moore')),
    JSON.stringify(authors.body.authors));

  const pricedComic = page1.body.data.find((c) => c.price !== null);
  const unpricedComic = page1.body.data.find((c) => c.price === null);
  const oneComic = await api('GET', `/api/comics/${pricedComic.catalog_id}`);
  check('GET /api/comics/:id returns that comic', oneComic.status === 200 && oneComic.body.catalog_id === pricedComic.catalog_id);
  check('price is a JSON number', typeof oneComic.body.price === 'number', `price ${oneComic.body.price}`);
  const unknownComic = await api('GET', '/api/comics/999999999');
  check('unknown comic id returns 404', unknownComic.status === 404);

  // ---- 3. Place an order + my orders ----
  section('3. Place an order and view my orders (customer)');
  const items = [{ catalog_id: pricedComic.catalog_id, quantity: 1 }, { catalog_id: pricedComic.catalog_id, quantity: 2 }];
  if (unpricedComic) items.push({ catalog_id: unpricedComic.catalog_id, quantity: 1 });
  const badOrder = await api('POST', '/api/orders', { token: customerToken, json: { items: [] } });
  check('an order with no items returns 400', badOrder.status === 400);
  const noTokenOrder = await api('POST', '/api/orders', { json: { items } });
  check('placing an order without a token returns 401', noTokenOrder.status === 401);

  const order = await api('POST', '/api/orders', { token: customerToken, json: { items } });
  const pricedLine = order.body.items && order.body.items.find((i) => i.catalog_id === pricedComic.catalog_id);
  check('POST /api/orders returns 201 with status "pending"',
    order.status === 201 && order.body.status === 'pending', `order #${order.body.order_id}`);
  check('the same comic listed twice is merged (quantity 1 + 2 = 3)', pricedLine && pricedLine.quantity === 3);
  check('unit_price is the comic price at order time', pricedLine && pricedLine.unit_price === pricedComic.price);
  if (unpricedComic) {
    const unpricedLine = order.body.items.find((i) => i.catalog_id === unpricedComic.catalog_id);
    check('a comic without a price is ordered with unit_price null', unpricedLine && unpricedLine.unit_price === null);
  }
  check('receipt_sent is reported', typeof order.body.receipt_sent === 'boolean',
    order.body.receipt_sent ? 'email sent - see the server console for the preview link'
      : 'email NOT sent - check SMTP settings / internet; the order is still saved');
  const orderId = order.body.order_id;

  const mine = await api('GET', '/api/orders/mine', { token: customerToken });
  check('GET /api/orders/mine shows the new order with its items',
    mine.status === 200 && mine.body.length === 1 && mine.body[0].order_id === orderId &&
    mine.body[0].items.length === order.body.items.length);

  // ---- 4. Admin: login + security ----
  section('4. Admin login and access control');
  const adminLogin = await api('POST', '/api/auth/login', {
    json: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  });
  check('admin login (credentials from .env) returns role "admin"',
    adminLogin.status === 200 && adminLogin.body.user.role === 'admin');
  const adminToken = adminLogin.body.token;
  const customerOnAdmin = await api('GET', '/api/admin/orders', { token: customerToken });
  check('a customer token on an admin route returns 403', customerOnAdmin.status === 403);
  const noTokenOnAdmin = await api('GET', '/api/admin/comics');
  check('no token on an admin route returns 401', noTokenOnAdmin.status === 401);
  const adminOrdering = await api('POST', '/api/orders', { token: adminToken, json: { items } });
  check('an admin token cannot place customer orders (403)', adminOrdering.status === 403);

  // ---- 5. Admin: add, edit, delete a comic ----
  section('5. Admin catalog: add, edit, delete');
  const sku = `SMOKE-${RUN_ID}-1`;
  const created = await api('POST', '/api/admin/comics', {
    token: adminToken,
    json: { sku, title: `Smoke Test Comic ${RUN_ID}`, issue_number: 1, publisher: 'Smoke Press', price: 4.99, category: 'BOOK' },
  });
  check('POST /api/admin/comics returns 201', created.status === 201, `catalog_id ${created.body.catalog_id}`);
  check('the new comic belongs to the admin (staff_id) and category BOOK became Book',
    created.body.staff_id === adminLogin.body.user.id && created.body.category === 'Book');
  const comicId = created.body.catalog_id;
  const duplicateSku = await api('POST', '/api/admin/comics', { token: adminToken, json: { sku, title: 'Copy' } });
  check('a duplicate SKU returns 409', duplicateSku.status === 409);
  const lowercaseSku = await api('POST', '/api/admin/comics', { token: adminToken, json: { sku: ` ${sku.toLowerCase()} `, title: 'Copy' } });
  check('the same SKU in lowercase (with spaces) is also a duplicate (409)', lowercaseSku.status === 409);
  const lowerCreated = await api('POST', '/api/admin/comics', { token: adminToken, json: { sku: `smoke-${RUN_ID.toLowerCase()}-lower`, title: `Smoke Lowercase ${RUN_ID}` } });
  check('a lowercase SKU is saved in uppercase', lowerCreated.status === 201 && lowerCreated.body.sku === `SMOKE-${RUN_ID}-LOWER`,
    `saved as ${lowerCreated.body.sku}`);
  const lowerEdited = await api('PUT', `/api/admin/comics/${lowerCreated.body.catalog_id}`, { token: adminToken, json: { sku: `smoke-${RUN_ID.toLowerCase()}-edit` } });
  check('editing the SKU also stores it in uppercase', lowerEdited.status === 200 && lowerEdited.body.sku === `SMOKE-${RUN_ID}-EDIT`);
  const missingTitle = await api('POST', '/api/admin/comics', { token: adminToken, json: { sku: `${sku}-X` } });
  check('a missing title returns 400', missingTitle.status === 400);
  const found = await api('GET', `/api/comics?search=${encodeURIComponent(`Smoke Test Comic ${RUN_ID}`)}`);
  check('the public search finds the new comic', found.body.total === 1);

  const edited = await api('PUT', `/api/admin/comics/${comicId}`, {
    token: adminToken, json: { price: '5.49', description: 'Edited by the smoke test' },
  });
  check('PUT changes only the sent fields',
    edited.status === 200 && edited.body.price === 5.49 && edited.body.description === 'Edited by the smoke test' &&
    edited.body.title === created.body.title);

  const deleted = await api('DELETE', `/api/admin/comics/${comicId}`, { token: adminToken });
  check('DELETE hides the comic (is_active false)', deleted.status === 200 && deleted.body.is_active === false);
  const publicAfterDelete = await api('GET', `/api/comics/${comicId}`);
  check('the hidden comic is gone from the public catalog (404)', publicAfterDelete.status === 404);
  const titleSearch = `/api/admin/comics?search=${encodeURIComponent(created.body.title)}`;
  const adminActiveOnly = await api('GET', titleSearch, { token: adminToken });
  const adminInactive = await api('GET', `${titleSearch}&include_inactive=true`, { token: adminToken });
  check('the admin still sees it with include_inactive=true (and not without)',
    adminActiveOnly.body.total === 0 && adminInactive.body.total === 1 && adminInactive.body.data[0].is_active === false);
  const orderHidden = await api('POST', '/api/orders', { token: customerToken, json: { items: [{ catalog_id: comicId, quantity: 1 }] } });
  check('a hidden comic cannot be ordered (400)', orderHidden.status === 400);

  // ---- 6. Admin: orders ----
  section('6. Admin orders: pending list and status');
  const pending = await api('GET', '/api/admin/orders', { token: adminToken });
  const ourPending = Array.isArray(pending.body) && pending.body.find((o) => o.order_id === orderId);
  check('the pending list contains the new order', pending.status === 200 && !!ourPending);
  check('the order shows the customer name and email',
    ourPending && ourPending.customer_name === CUSTOMER.name && ourPending.customer_email === CUSTOMER.email);
  const badStatus = await api('PATCH', `/api/admin/orders/${orderId}/status`, { token: adminToken, json: { status: 'shipped' } });
  check('an invalid status returns 400', badStatus.status === 400);
  const unknownOrder = await api('PATCH', '/api/admin/orders/999999999/status', { token: adminToken, json: { status: 'contacted' } });
  check('an unknown order returns 404', unknownOrder.status === 404);
  const contacted = await api('PATCH', `/api/admin/orders/${orderId}/status`, { token: adminToken, json: { status: 'contacted' } });
  check('PATCH status to "contacted" returns the updated order', contacted.status === 200 && contacted.body.status === 'contacted');
  const pendingAfter = await api('GET', '/api/admin/orders?status=pending', { token: adminToken });
  const contactedList = await api('GET', '/api/admin/orders?status=contacted', { token: adminToken });
  check('the order left the pending list and is in the contacted list',
    !pendingAfter.body.some((o) => o.order_id === orderId) && contactedList.body.some((o) => o.order_id === orderId));
  const mineAfter = await api('GET', '/api/orders/mine', { token: customerToken });
  check('the customer sees the new status too', mineAfter.body[0].status === 'contacted');

  // ---- 7. Admin: CSV import ----
  section('7. Admin CSV import');
  const csvForm = () => {
    const form = new FormData();
    form.append('file', new Blob([buildCsv(sku)], { type: 'text/csv' }), 'smoke.csv');
    return form;
  };
  const firstImport = await api('POST', '/api/admin/comics/import', { token: adminToken, form: csvForm() });
  check('first import: 2 added, 1 updated (the hidden comic), 1 skipped',
    firstImport.status === 200 && firstImport.body.added === 2 && firstImport.body.updated === 1 && firstImport.body.skipped === 1,
    JSON.stringify(firstImport.body));
  check('the skipped row has reason "missing title"',
    firstImport.body.skipped_rows && firstImport.body.skipped_rows[0].reason === 'missing title' && firstImport.body.skipped_rows[0].row === 3);
  const secondImport = await api('POST', '/api/admin/comics/import', { token: adminToken, form: csvForm() });
  check('importing the same file again: 0 added, 3 updated (no duplicates)',
    secondImport.body.added === 0 && secondImport.body.updated === 3, JSON.stringify(secondImport.body));
  const hiddenAfterImport = await api('GET', `/api/admin/comics/${comicId}`, { token: adminToken });
  check('the hidden comic stays hidden after the import (but its data was updated)',
    hiddenAfterImport.body.is_active === false && hiddenAfterImport.body.price === 6.5);
  const imported = await api('GET', `/api/comics?search=${encodeURIComponent('Smoke CSV')}`);
  check('imported comics are in the public catalog, PI price is null',
    imported.body.total === 2 && imported.body.data.some((c) => c.price === null));
  const customerImport = await api('POST', '/api/admin/comics/import', { token: customerToken, form: csvForm() });
  check('a customer cannot import (403)', customerImport.status === 403);
  const noFile = await api('POST', '/api/admin/comics/import', { token: adminToken, form: new FormData() });
  check('an import without a file returns 400', noFile.status === 400);

  // ---- 8. No password hashes anywhere ----
  section('8. Responses');
  check('no response contained "password_hash" or a bcrypt hash',
    !allResponseText.some((t) => /password_hash|\$2[aby]\$\d\d\$/.test(t)), `${allResponseText.length} responses checked`);
}

main()
  .catch((err) => {
    failed++;
    console.error('\nSmoke test crashed:', err);
  })
  .finally(async () => {
    try {
      console.log(`\nCleaning up test data: removed ${await cleanUp()}`);
    } catch (err) {
      console.error('Clean-up failed:', err.message);
    }
    await pool.end();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exitCode = failed > 0 ? 1 : 0;
  });
