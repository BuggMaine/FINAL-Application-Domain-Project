// Sends the two order emails with Nodemailer:
//   1. the order to the shop (STORE_EMAIL), with Reply-To set to the customer
//   2. a copy to the customer
// Both list every comic ordered and, if any, the standing orders (next issues of a series).
// Cancelling standing orders sends the same pair (shop first, then the customer).
// Nothing is saved: the emails are the only record of an order.
//
// Development: if SMTP_HOST is empty, a free Ethereal test account is created and the
// emails are "sent" there. Nothing reaches a real inbox; open the preview URLs printed
// in the console to see them.
// Production (e.g. Gmail): set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and STORE_EMAIL in .env
// (MAIL_FROM is optional: SMTP_USER is used when it is empty).
// The shop email and the customer copy (orders AND cancellations) always use the same transporter.
// Never log SMTP_USER, SMTP_PASS or any email address: only the reference, counts and error CODES.
const nodemailer = require('nodemailer');

const SHOP_NAME = 'Dr No Comics';
const DEV_STORE_EMAIL = 'store@example.com'; // only used when SMTP_HOST is empty

// Give up quickly if the mail server cannot be reached, so the customer is not kept waiting.
const TIMEOUTS = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 };

let transporterPromise = null; // created once, then reused
let usingEthereal = false;

async function createTransporter() {
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT) || 587;
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = TLS from the start; 587 = STARTTLS
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      ...TIMEOUTS,
    });
  }

  const account = await nodemailer.createTestAccount();
  usingEthereal = true;
  console.log('Email: SMTP_HOST is empty, using an Ethereal test inbox (emails are not really delivered).');
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
    ...TIMEOUTS,
  });
}

function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = createTransporter().catch((err) => {
      transporterPromise = null; // try again next time
      throw err;
    });
  }
  return transporterPromise;
}

/** true = real mail through SMTP_HOST (e.g. Gmail); false = Ethereal test inbox. */
const isRealEmail = () => Boolean(process.env.SMTP_HOST);

// A plain reason for a failed SMTP login/connection, from the error CODE only. The error message is
// never printed: a server reply could contain the user name.
function describeSmtpError(err) {
  const code = (err && (err.code || err.responseCode)) || 'unknown';
  if (code === 'EAUTH' || code === 535 || code === 534) {
    return 'Gmail refused the login. Check SMTP_USER and SMTP_PASS (must be an App Password).';
  }
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ENOTFOUND', 'ECONNREFUSED', 'ETLS'].includes(code)) {
    return `cannot reach the mail server (${code}). Check SMTP_HOST / SMTP_PORT (Gmail: smtp.gmail.com, 465) and the internet connection.`;
  }
  return `the mail server login failed (${code}). Check the SMTP_* settings in .env.`;
}

/**
 * Called once at startup. Real mail: verifies the SMTP login. Test mode: creates the Ethereal
 * account. Logs ONE "Email: ..." line and never throws (the server keeps running; orders would
 * then get the friendly "could not send" message).
 * @returns {Promise<boolean>} true if email is ready
 */
async function checkEmailSetup() {
  try {
    const transporter = await getTransporter(); // test mode logs its own "Email:" line here
    if (!isRealEmail()) return true;
    await transporter.verify();
    const port = Number(process.env.SMTP_PORT) || 587;
    console.log(`Email: real mail via ${process.env.SMTP_HOST}:${port} (login OK).`);
    return true;
  } catch (err) {
    console.error(
      isRealEmail()
        ? `Email: ${describeSmtpError(err)}`
        : `Email: test mode, but the Ethereal test inbox could not be reached (${err.code || 'unknown'}).`
    );
    return false;
  }
}

// ---- Building the emails ----

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = (amount) => `$${amount.toFixed(2)}`;
const priceText = (item) => (item.unit_price === null ? 'Price to be confirmed' : `${money(item.unit_price)} each`);

const UNPRICED_NOTE =
  'Some items do not have a price yet ("Price to be confirmed"). They are not included in the total above.';

// The comics ordered now. withSku: the shop's copy also shows the SKU column.
function itemsTable(items, { withSku = false } = {}) {
  const cell = 'padding:4px 8px';
  const rows = items
    .map(
      (i) => `<tr>
        <td style="${cell}">${escapeHtml(i.title)}</td>
        ${withSku ? `<td style="${cell}">${escapeHtml(i.id)}</td>` : ''}
        <td style="${cell};text-align:center">${escapeHtml(i.quantity)}</td>
        <td style="${cell}">${escapeHtml(priceText(i))}</td>
      </tr>`
    )
    .join('');
  return `<table style="border-collapse:collapse" border="1">
      <tr><th style="${cell}">Item</th>${withSku ? `<th style="${cell}">SKU</th>` : ''}<th style="${cell}">Qty</th><th style="${cell}">Price</th></tr>
      ${rows}
    </table>`;
}

const itemLines = (items) => items.map((i) => `  - ${i.quantity} x ${i.title} - ${priceText(i)} [${i.id}]`);

// ---- Standing orders ("also order every next issue of this series") ----
// order.standingOrders: [{ seriesTitle, seriesKey, startsWithIssue, fromSku }], may be empty or missing.

const standingList = (order) => order.standingOrders || [];
const BOX = 'border:2px solid #b91c1c;background:#fef2f2;padding:8px 12px;margin:12px 0';

const CUSTOMER_STANDING_NOTE =
  "To stop, use 'My Standing Orders' on the site or reply to this email.";

function storeStandingText(order) {
  const list = standingList(order);
  if (list.length === 0) return [];
  return [
    '',
    '*** STANDING ORDERS (add to pull list) ***',
    ...list.map((s) => `  - ${s.seriesTitle}: starting with #${s.startsWithIssue}, standard cover (Cover A)  [ordered from ${s.fromSku}]`),
  ];
}

function storeStandingHtml(order) {
  const list = standingList(order);
  if (list.length === 0) return '';
  const rows = list
    .map(
      (s) => `<li><strong>${escapeHtml(s.seriesTitle)}</strong>: starting with #${escapeHtml(s.startsWithIssue)},
        standard cover (Cover A) <span style="color:#555">[ordered from ${escapeHtml(s.fromSku)}]</span></li>`
    )
    .join('');
  return `<div style="${BOX}">
      <p style="margin:0 0 4px"><strong>STANDING ORDERS (add to pull list)</strong></p>
      <ul style="margin:0;padding-left:20px">${rows}</ul>
    </div>`;
}

function customerStandingText(order) {
  const list = standingList(order);
  if (list.length === 0) return [];
  return [
    '',
    'Your standing orders:',
    "Dr. No's will set aside each new issue of these series for you, starting with the issue shown (standard cover).",
    ...list.map((s) => `  - ${s.seriesTitle}, starting with #${s.startsWithIssue} (standard cover)`),
    CUSTOMER_STANDING_NOTE,
  ];
}

function customerStandingHtml(order) {
  const list = standingList(order);
  if (list.length === 0) return '';
  const rows = list
    .map((s) => `<li><strong>${escapeHtml(s.seriesTitle)}</strong>, starting with #${escapeHtml(s.startsWithIssue)} (standard cover)</li>`)
    .join('');
  return `<div style="${BOX}">
      <p style="margin:0 0 4px"><strong>Your standing orders</strong></p>
      <p style="margin:0 0 4px">Dr. No's will set aside each new issue of these series for you, starting with the issue shown (standard cover).</p>
      <ul style="margin:0 0 4px;padding-left:20px">${rows}</ul>
      <p style="margin:0">${escapeHtml(CUSTOMER_STANDING_NOTE)}</p>
    </div>`;
}

/**
 * @param {{ name: string, email: string }} customer  name may be ''
 * @param {{ reference: string, placedAt: Date, items: Array<{id,title,quantity,unit_price}>, total: number,
 *           standingOrders?: Array<{seriesTitle,seriesKey,startsWithIssue,fromSku}> }} order
 */
function buildCustomerEmail(customer, order) {
  const hasUnpriced = order.items.some((i) => i.unit_price === null);
  const greeting = customer.name ? `Hi ${customer.name},` : 'Hi,';
  const when = order.placedAt.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
  const contact = `${SHOP_NAME} will contact you by email about your order. We do not keep your email or your order on our server, so please keep this message.`;

  const text = [
    greeting,
    '',
    `Thank you for your order with ${SHOP_NAME}.`,
    '',
    `Reference: ${order.reference}`,
    `Date:      ${when}`,
    '',
    'Items:',
    ...itemLines(order.items).map((l) => l.replace(/ \[[^\]]*\]$/, '')),
    '',
    `Total of priced items: ${money(order.total)}`,
    ...(hasUnpriced ? ['', UNPRICED_NOTE] : []),
    ...customerStandingText(order),
    '',
    contact,
    '',
    SHOP_NAME,
  ].join('\n');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p>${escapeHtml(greeting)}</p>
    <p>Thank you for your order with ${SHOP_NAME}.</p>
    <p><strong>Reference:</strong> ${escapeHtml(order.reference)}<br><strong>Date:</strong> ${escapeHtml(when)}</p>
    ${itemsTable(order.items)}
    <p><strong>Total of priced items:</strong> ${money(order.total)}</p>
    ${hasUnpriced ? `<p>${escapeHtml(UNPRICED_NOTE)}</p>` : ''}
    ${customerStandingHtml(order)}
    <p>${escapeHtml(contact)}</p>
    <p>${SHOP_NAME}</p>
  </div>`;

  return { subject: `Your ${SHOP_NAME} order ${order.reference}`, text, html };
}

function buildStoreEmail(customer, order) {
  const unpriced = order.items.filter((i) => i.unit_price === null);
  const who = customer.name ? `${customer.name} <${customer.email}>` : customer.email;
  const when = order.placedAt.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });

  const text = [
    `New online order ${order.reference}`,
    `Placed: ${when}`,
    `Customer: ${who}`,
    '(Reply to this email to reach the customer.)',
    '',
    'Items (SKU in brackets):',
    ...itemLines(order.items),
    '',
    `Total of priced items: ${money(order.total)}`,
    ...(unpriced.length ? ['', `PRICE INQUIRY (PI) items - please email the price to the customer: ${unpriced.map((i) => i.title).join('; ')}`] : []),
    ...storeStandingText(order),
  ].join('\n');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p><strong>New online order ${escapeHtml(order.reference)}</strong><br>Placed: ${escapeHtml(when)}<br>
       Customer: ${escapeHtml(who)} <em>(reply to this email to reach the customer)</em></p>
    ${itemsTable(order.items, { withSku: true })}
    <p><strong>Total of priced items:</strong> ${money(order.total)}</p>
    ${unpriced.length ? `<p><strong>PI items - please email the price to the customer:</strong> ${escapeHtml(unpriced.map((i) => i.title).join('; '))}</p>` : ''}
    ${storeStandingHtml(order)}
  </div>`;

  const flags = [unpriced.length && '(has PI items)', standingList(order).length && '(has standing orders)'].filter(Boolean);
  return { subject: [`New order ${order.reference}`, ...flags].join(' '), text, html };
}

// ---- Cancelling standing orders ----
// cancellation: { reference, placedAt: Date, series: [{ seriesKey, seriesTitle }] }
// The series text comes from the customer's browser (it cannot be checked against this month's CSV),
// so it is always escaped in the HTML.

const seriesLines = (series) => series.map((s) => `  - ${s.seriesTitle}`);
const seriesListHtml = (series) =>
  `<ul style="margin:0;padding-left:20px">${series.map((s) => `<li><strong>${escapeHtml(s.seriesTitle)}</strong></li>`).join('')}</ul>`;

function buildCancelStoreEmail(customer, cancellation) {
  const who = customer.name ? `${customer.name} <${customer.email}>` : customer.email;
  const when = cancellation.placedAt.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
  const action = "Please REMOVE these series from this customer's pull list (standing orders):";

  const text = [
    `Cancel standing order(s) ${cancellation.reference}`,
    `Sent: ${when}`,
    `Customer: ${who}`,
    '(Reply to this email to reach the customer.)',
    '',
    `*** ${action} ***`,
    ...seriesLines(cancellation.series),
  ].join('\n');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p><strong>Cancel standing order(s) ${escapeHtml(cancellation.reference)}</strong><br>Sent: ${escapeHtml(when)}<br>
       Customer: ${escapeHtml(who)} <em>(reply to this email to reach the customer)</em></p>
    <div style="${BOX}">
      <p style="margin:0 0 4px"><strong>${escapeHtml(action)}</strong></p>
      ${seriesListHtml(cancellation.series)}
    </div>
  </div>`;

  return { subject: `Cancel standing order(s) ${cancellation.reference}`, text, html };
}

function buildCancelCustomerEmail(customer, cancellation) {
  const greeting = customer.name ? `Hi ${customer.name},` : 'Hi,';
  const when = cancellation.placedAt.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
  const intro = `We have asked ${SHOP_NAME} to stop setting aside new issues of these series for you:`;
  const after =
    'Issues you already ordered are not affected. If this was a mistake, reply to this email. We do not keep your email on our server, so please keep this message.';

  const text = [
    greeting,
    '',
    intro,
    ...seriesLines(cancellation.series),
    '',
    `Reference: ${cancellation.reference}`,
    `Date:      ${when}`,
    '',
    after,
    '',
    SHOP_NAME,
  ].join('\n');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(intro)}</p>
    ${seriesListHtml(cancellation.series)}
    <p><strong>Reference:</strong> ${escapeHtml(cancellation.reference)}<br><strong>Date:</strong> ${escapeHtml(when)}</p>
    <p>${escapeHtml(after)}</p>
    <p>${SHOP_NAME}</p>
  </div>`;

  return { subject: `Your ${SHOP_NAME} standing order cancellation ${cancellation.reference}`, text, html };
}

// ---- Sending ----

function logPreview(label, info) {
  if (usingEthereal) console.log(`Email preview (${label}): ${nodemailer.getTestMessageUrl(info)}`);
}

/**
 * For log lines: the error CODE only (e.g. "EAUTH 535", "EENVELOPE 550"). A mail server's message
 * can contain an email address (e.g. a rejected recipient), so it is never logged.
 */
function errorCode(err) {
  return [err && err.code, err && err.responseCode].filter(Boolean).join(' ') || 'unknown error';
}

// Real mail: MAIL_FROM, or the Gmail account itself (Gmail rewrites any other From anyway).
// Test mode: MAIL_FROM or a placeholder.
function fromAddress() {
  if (process.env.MAIL_FROM) return process.env.MAIL_FROM;
  if (isRealEmail()) return { name: SHOP_NAME, address: process.env.SMTP_USER };
  return `${SHOP_NAME} <orders@drnos.com>`;
}
// Object form: the address is used as ONE recipient, never split on commas.
const customerAddress = (customer) => ({ name: customer.name || customer.email, address: customer.email });

// To the shop, with Reply-To set to the customer.
async function sendToShop(customer, { subject, text, html }, label) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({
    from: fromAddress(),
    to: process.env.STORE_EMAIL || (process.env.SMTP_HOST ? undefined : DEV_STORE_EMAIL),
    replyTo: customerAddress(customer),
    subject,
    text,
    html,
  });
  logPreview(label, info);
}

async function sendToCustomer(customer, { subject, text, html }, label) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail({ from: fromAddress(), to: customerAddress(customer), subject, text, html });
  logPreview(label, info);
}

/**
 * Sends the order to the shop. Throws if that fails: then the order is lost, so the caller
 * must tell the customer to try again.
 */
async function sendStoreEmail(customer, order) {
  await sendToShop(customer, buildStoreEmail(customer, order), `shop, ${order.reference}`);
}

/** Sends the customer's copy. The caller decides what to do if this throws. */
async function sendCustomerEmail(customer, order) {
  await sendToCustomer(customer, buildCustomerEmail(customer, order), `customer, ${order.reference}`);
}

/** Sends a cancellation to the shop. Throws if that fails: then nothing was cancelled. */
async function sendCancelStoreEmail(customer, cancellation) {
  await sendToShop(customer, buildCancelStoreEmail(customer, cancellation), `shop, ${cancellation.reference}`);
}

/** Sends the customer's copy of a cancellation. The caller decides what to do if this throws. */
async function sendCancelCustomerEmail(customer, cancellation) {
  await sendToCustomer(customer, buildCancelCustomerEmail(customer, cancellation), `customer, ${cancellation.reference}`);
}

/**
 * One short test email to the shop (STORE_EMAIL) only, through the same transporter as orders.
 * Used by scripts/email-test.js. No customer address is involved.
 */
async function sendShopTestEmail() {
  const transporter = await getTransporter();
  const when = new Date().toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
  await transporter.sendMail({
    from: fromAddress(),
    to: process.env.STORE_EMAIL,
    subject: `${SHOP_NAME} website: test email`,
    text: `This is a test email from the ${SHOP_NAME} ordering site (${when}).\nIf you can read this, orders and cancellations will reach this inbox.`,
  });
}

module.exports = {
  isRealEmail,
  checkEmailSetup,
  describeSmtpError,
  errorCode,
  sendShopTestEmail,
  sendStoreEmail,
  sendCustomerEmail,
  buildStoreEmail,
  buildCustomerEmail,
  sendCancelStoreEmail,
  sendCancelCustomerEmail,
  buildCancelStoreEmail,
  buildCancelCustomerEmail,
};
