// Sends the order confirmation email with Nodemailer.
//
// Development: if SMTP_HOST is empty, a free Ethereal test account is created and the
// email is "sent" there. Nothing reaches a real inbox; open the preview URL printed
// in the console to see the email.
// Production: set SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS in .env.
const nodemailer = require('nodemailer');

const CURRENCY = '$'; // distributor prices are in US dollars
const SHOP_NAME = 'Dr No Comics';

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
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
      ...TIMEOUTS,
    });
  }

  // No SMTP settings: use an Ethereal test inbox.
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

// ---- Building the email ----

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPrice(amount) {
  return `${CURRENCY}${amount.toFixed(2)}`;
}

function formatDate(date) {
  return new Date(date).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
}

// "ALANDAL HC (Issue 1)"
function itemName(item) {
  return item.issue_number !== null && item.issue_number !== undefined
    ? `${item.title} (Issue ${item.issue_number})`
    : item.title;
}

function itemPriceText(item) {
  return item.unit_price === null ? 'Price to be confirmed' : `${formatPrice(item.unit_price)} each`;
}

// Total of the items that have a price. Calculated in cents to avoid rounding errors.
function pricedTotal(items) {
  const cents = items
    .filter((item) => item.unit_price !== null)
    .reduce((sum, item) => sum + Math.round(item.unit_price * 100) * item.quantity, 0);
  return cents / 100;
}

/**
 * Builds the confirmation email.
 * @param {{ name, email }} customer
 * @param {{ order_id, order_date }} order
 * @param {Array<{ title, issue_number, quantity, unit_price }>} items
 * @returns {{ subject, text, html }}
 */
function buildOrderEmail(customer, order, items) {
  const total = pricedTotal(items);
  const hasUnpriced = items.some((item) => item.unit_price === null);
  const subject = `Your ${SHOP_NAME} order #${order.order_id}`;
  const contactLine = `${SHOP_NAME} will contact you by email about your order.`;
  const unpricedNote =
    'Some items do not have a price yet ("Price to be confirmed"). They are not included ' +
    'in the total above; we will confirm their price with you.';

  // Plain text version
  const textLines = [
    `Hi ${customer.name},`,
    '',
    `Thank you for your order with ${SHOP_NAME}.`,
    '',
    `Order number: ${order.order_id}`,
    `Order date:   ${formatDate(order.order_date)}`,
    '',
    'Items:',
    ...items.map((item) => `  - ${item.quantity} x ${itemName(item)} - ${itemPriceText(item)}`),
    '',
    `Total of priced items: ${formatPrice(total)}`,
  ];
  if (hasUnpriced) textLines.push('', unpricedNote);
  textLines.push('', contactLine, '', SHOP_NAME);
  const text = textLines.join('\n');

  // Simple HTML version (all customer and catalog text is escaped)
  const rows = items
    .map(
      (item) => `<tr>
        <td style="padding:4px 8px">${escapeHtml(itemName(item))}</td>
        <td style="padding:4px 8px;text-align:center">${item.quantity}</td>
        <td style="padding:4px 8px">${escapeHtml(itemPriceText(item))}</td>
      </tr>`
    )
    .join('');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px">
    <p>Hi ${escapeHtml(customer.name)},</p>
    <p>Thank you for your order with ${SHOP_NAME}.</p>
    <p><strong>Order number:</strong> ${order.order_id}<br>
       <strong>Order date:</strong> ${escapeHtml(formatDate(order.order_date))}</p>
    <table style="border-collapse:collapse" border="1">
      <tr><th style="padding:4px 8px">Item</th><th style="padding:4px 8px">Qty</th><th style="padding:4px 8px">Price</th></tr>
      ${rows}
    </table>
    <p><strong>Total of priced items:</strong> ${formatPrice(total)}</p>
    ${hasUnpriced ? `<p>${escapeHtml(unpricedNote)}</p>` : ''}
    <p>${contactLine}</p>
    <p>${SHOP_NAME}</p>
  </div>`;

  return { subject, text, html };
}

/**
 * Sends the order confirmation. Throws if sending fails (the caller decides what to do).
 */
async function sendOrderConfirmation(customer, order, items) {
  const transporter = await getTransporter();
  const { subject, text, html } = buildOrderEmail(customer, order, items);

  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || `${SHOP_NAME} <orders@drnos.com>`,
    // Object form: the address is used as ONE recipient, never split on commas.
    to: { name: customer.name, address: customer.email },
    subject,
    text,
    html,
  });

  if (usingEthereal) {
    console.log(`Email preview for order #${order.order_id}: ${nodemailer.getTestMessageUrl(info)}`);
  }
  return info;
}

module.exports = { sendOrderConfirmation, buildOrderEmail };
