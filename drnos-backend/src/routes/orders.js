// POST /api/orders: complete an order. Stateless: nothing is written to disk or a database.
//
// The browser sends { email, name?, items: [{ id (SKU), quantity }] }. Title and price are
// looked up in the CSV here, so the browser cannot change a price. Then two emails go out
// (shop first, then the customer's copy) and the customer gets a reference number back.
const crypto = require('crypto');
const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { isNonEmptyString, normalizeEmail, isValidEmail, httpError } = require('../utils/validation');
const { rateLimit } = require('../utils/rateLimit');
const { getCatalog } = require('../services/catalogFile');
const { sendStoreEmail, sendCustomerEmail } = require('../services/emailService');

const router = express.Router();

const MAX_LINES = 100;
const MAX_QTY = 99;
const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I, easy to read over the phone

// e.g. DN-261106-7QK2. Only a label for the emails; it is not stored, so it is not unique forever.
function makeReference(date) {
  const yymmdd = date.toISOString().slice(2, 10).replace(/-/g, '');
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += REF_CHARS[crypto.randomInt(REF_CHARS.length)];
  return `DN-${yymmdd}-${suffix}`;
}

function centsTotal(items) {
  const cents = items
    .filter((i) => i.unit_price !== null)
    .reduce((sum, i) => sum + Math.round(i.unit_price * 100) * i.quantity, 0);
  return cents / 100;
}

router.post(
  '/',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }),
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    const email = normalizeEmail(body.email);
    if (!isValidEmail(email) || email.length > 150) throw httpError(400, 'Enter a valid email address, like name@example.com');

    let name = '';
    if (body.name !== undefined && body.name !== null && body.name !== '') {
      if (typeof body.name !== 'string') throw httpError(400, 'Name must be text');
      name = body.name.replace(/[\r\n\t]+/g, ' ').trim();
      if (name.length > 100) throw httpError(400, 'Name must be at most 100 characters');
    }

    // Optional message from the customer to the shop (plain text, goes into both emails).
    let note = '';
    if (body.note !== undefined && body.note !== null && body.note !== '') {
      if (typeof body.note !== 'string') throw httpError(400, 'Message must be text');
      note = body.note.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, '').replace(/\n{3,}/g, '\n\n').trim();
      if (note.length > 500) throw httpError(400, 'Message must be at most 500 characters');
    }

    if (!Array.isArray(body.items) || body.items.length === 0) throw httpError(400, 'Your cart is empty');
    if (body.items.length > MAX_LINES) throw httpError(400, `An order can have at most ${MAX_LINES} different items`);

    // Merge repeated SKUs, then check quantities.
    const wanted = new Map();
    for (const line of body.items) {
      if (!line || !isNonEmptyString(line.id)) throw httpError(400, 'Every item needs an id');
      if (!Number.isInteger(line.quantity) || line.quantity < 1) throw httpError(400, 'Each quantity must be a whole number of 1 or more');
      const id = line.id.trim();
      wanted.set(id, (wanted.get(id) || 0) + line.quantity);
    }
    for (const [id, qty] of wanted) {
      if (qty > MAX_QTY) throw httpError(400, `You can order at most ${MAX_QTY} of one item (${id})`);
    }

    // Look every item up in the catalog file.
    const catalog = getCatalog();
    const missing = [...wanted.keys()].filter((id) => !catalog.has(id));
    if (missing.length > 0) {
      throw httpError(400, `No longer in the catalog: ${missing.slice(0, 5).join(', ')}. Remove ${missing.length === 1 ? 'it' : 'them'} from your cart and try again.`);
    }
    const items = [...wanted].map(([id, quantity]) => {
      const entry = catalog.get(id);
      return { id, title: entry.title, quantity, unit_price: entry.price };
    });

    const placedAt = new Date();
    const order = { reference: makeReference(placedAt), placedAt, items, total: centsTotal(items), note };
    const customer = { name, email };

    // 1. The shop. If this fails the order would be lost, so tell the customer to retry.
    try {
      await sendStoreEmail(customer, order);
    } catch (err) {
      console.error(`Order ${order.reference}: could not email the shop: ${err.message}`);
      throw httpError(502, 'We could not send your order to the shop. Nothing was ordered. Please try again in a few minutes.');
    }

    // 2. The customer's copy. The shop already has the order, so a failure here is not fatal.
    let receiptSent = true;
    try {
      await sendCustomerEmail(customer, order);
    } catch (err) {
      receiptSent = false;
      console.error(`Order ${order.reference}: shop was emailed, customer copy failed: ${err.message}`);
    }

    console.log(`Order ${order.reference}: ${items.length} item(s), receipt ${receiptSent ? 'sent' : 'NOT sent'}`); // no customer details are logged
    res.status(201).json({
      reference: order.reference,
      receipt_sent: receiptSent,
      items: items.map(({ id, title, quantity, unit_price }) => ({ id, title, quantity, unit_price })),
      total: order.total,
    });
  })
);

module.exports = router;
