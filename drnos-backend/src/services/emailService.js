// Sends the two order emails with Nodemailer:
//   1. the order to the shop (STORE_EMAIL), with Reply-To set to the customer
//   2. a copy to the customer
// Nothing is saved: the emails are the only record of an order.
//
// Development: if SMTP_HOST is empty, a free Ethereal test account is created and the
// emails are "sent" there. Nothing reaches a real inbox; open the preview URLs printed
// in the console to see them.
// Production: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM and STORE_EMAIL in .env.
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
// The whole line (quantity x price), with the single price in brackets when there is more than one.
const priceText = (item) =>
  item.unit_price === null
    ? 'Price to be confirmed'
    : item.quantity > 1
      ? `${money((Math.round(item.unit_price * 100) * item.quantity) / 100)} (${money(item.unit_price)} each)`
      : money(item.unit_price);

const UNPRICED_NOTE =
  'Some items do not have a price yet ("Price to be confirmed"). They are not included in the total above.';

function itemsTable(items) {
  const rows = items
    .map(
      (i) => `<tr>
        <td style="padding:4px 8px">${escapeHtml(i.title)}</td>
        <td style="padding:4px 8px;text-align:center">${i.quantity}</td>
        <td style="padding:4px 8px">${escapeHtml(priceText(i))}</td>
      </tr>`
    )
    .join('');
  return `<table style="border-collapse:collapse" border="1">
      <tr><th style="padding:4px 8px">Item</th><th style="padding:4px 8px">Qty</th><th style="padding:4px 8px">Price</th></tr>
      ${rows}
    </table>`;
}

const itemLines = (items) => items.map((i) => `  - ${i.quantity} x ${i.title} - ${priceText(i)} [${i.id}]`);

/**
 * @param {{ name: string, email: string }} customer  name may be ''
 * @param {{ reference: string, placedAt: Date, items: Array<{id,title,quantity,unit_price}>, total: number }} order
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
    ...(order.note ? ['', 'Your message to the shop:', order.note] : []),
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
    ${order.note ? `<p><strong>Your message to the shop:</strong><br>${escapeHtml(order.note).replace(/\n/g, '<br>')}</p>` : ''}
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
    ...(order.note ? ['', 'MESSAGE FROM THE CUSTOMER:', order.note] : []),
  ].join('\n');

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p><strong>New online order ${escapeHtml(order.reference)}</strong><br>Placed: ${escapeHtml(when)}<br>
       Customer: ${escapeHtml(who)} <em>(reply to this email to reach the customer)</em></p>
    ${itemsTable(order.items)}
    <p><strong>Total of priced items:</strong> ${money(order.total)}</p>
    ${order.note ? `<p><strong>MESSAGE FROM THE CUSTOMER:</strong><br>${escapeHtml(order.note).replace(/\n/g, '<br>')}</p>` : ''}
    ${unpriced.length ? `<p><strong>PI items - please email the price to the customer:</strong> ${escapeHtml(unpriced.map((i) => i.title).join('; '))}</p>` : ''}
  </div>`;

  return { subject: `New order ${order.reference}${unpriced.length ? ' (has PI items)' : ''}${order.note ? ' (MESSAGE)' : ''}`, text, html };
}

function logPreview(label, info) {
  if (usingEthereal) console.log(`Email preview (${label}): ${nodemailer.getTestMessageUrl(info)}`);
}

/**
 * Sends the order to the shop. Throws if that fails: then the order is lost, so the caller
 * must tell the customer to try again.
 */
async function sendStoreEmail(customer, order) {
  const transporter = await getTransporter();
  const { subject, text, html } = buildStoreEmail(customer, order);
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || `${SHOP_NAME} <orders@drnos.com>`,
    to: process.env.STORE_EMAIL || (process.env.SMTP_HOST ? undefined : DEV_STORE_EMAIL),
    // Object form: the address is used as ONE recipient, never split on commas.
    replyTo: { name: customer.name || customer.email, address: customer.email },
    subject,
    text,
    html,
  });
  logPreview(`shop, ${order.reference}`, info);
}

/** Sends the customer's copy. The caller decides what to do if this throws. */
async function sendCustomerEmail(customer, order) {
  const transporter = await getTransporter();
  const { subject, text, html } = buildCustomerEmail(customer, order);
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || `${SHOP_NAME} <orders@drnos.com>`,
    to: { name: customer.name || customer.email, address: customer.email },
    subject,
    text,
    html,
  });
  logPreview(`customer, ${order.reference}`, info);
}

module.exports = { sendStoreEmail, sendCustomerEmail, buildStoreEmail, buildCustomerEmail };
