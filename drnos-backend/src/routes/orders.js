// POST /api/orders: complete an order. Stateless: nothing is written to disk or a database.
//
// The browser sends { email, name?, items: [{ id (SKU), quantity, standingOrder? }] }. Title and
// price are looked up in the CSV here, so the browser cannot change a price. Then two emails go out
// (shop first, then the customer's copy) and the customer gets a reference number back.
//
// standingOrder: true on an item = "also order every next issue of this series". The comic itself
// is still ordered now. The series comes from the CATALOG entry (services/series.js), never from the
// browser. Standing orders are not stored either: they are listed in both emails, and the shop
// keeps them on its pull list.
const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { isNonEmptyString, normalizeEmail, isValidEmail, httpError } = require('../utils/validation');
const { rateLimit } = require('../utils/rateLimit');
const { makeReference } = require('../utils/reference');
const { getCatalog } = require('../services/catalogFile');
const { sendStoreEmail, sendCustomerEmail, errorCode } = require('../services/emailService');

const router = express.Router();

const MAX_LINES = 100;
const MAX_QTY = 99;
const MAX_STANDING = 20;

// Counted only for valid orders (just before the emails), so only requests that send email count.
const orderLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

function centsTotal(items) {
  const cents = items
    .filter((i) => i.unit_price !== null)
    .reduce((sum, i) => sum + Math.round(i.unit_price * 100) * i.quantity, 0);
  return cents / 100;
}

router.post(
  '/',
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

    if (!Array.isArray(body.items) || body.items.length === 0) throw httpError(400, 'Your cart is empty');
    if (body.items.length > MAX_LINES) throw httpError(400, `An order can have at most ${MAX_LINES} different items`);

    // Merge repeated SKUs, then check quantities. A SKU is a standing order if any of its lines says so.
    const wanted = new Map();
    const standingIds = new Set();
    for (const line of body.items) {
      if (!line || !isNonEmptyString(line.id)) throw httpError(400, 'Every item needs an id');
      if (!Number.isInteger(line.quantity) || line.quantity < 1) throw httpError(400, 'Each quantity must be a whole number of 1 or more');
      if (line.standingOrder !== undefined && typeof line.standingOrder !== 'boolean') {
        throw httpError(400, 'standingOrder must be true or false');
      }
      const id = line.id.trim();
      wanted.set(id, (wanted.get(id) || 0) + line.quantity);
      if (line.standingOrder === true) standingIds.add(id);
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

    // Standing orders: one per series (two covers of the same series are one standing order).
    const bySeries = new Map();
    for (const id of standingIds) {
      const entry = catalog.get(id);
      const series = entry.series;
      if (!series) throw httpError(400, `${entry.title} is not part of a numbered series, so it can't be a recurring order.`);
      if (series.isFinal) {
        throw httpError(400, `${series.seriesTitle} #${series.issue} is the last issue of its series, so there is no next issue to order.`);
      }
      const seen = bySeries.get(series.seriesKey);
      if (!seen || series.nextIssue > seen.startsWithIssue) {
        bySeries.set(series.seriesKey, {
          seriesTitle: series.seriesTitle,
          seriesKey: series.seriesKey,
          startsWithIssue: series.nextIssue,
          fromSku: id,
        });
      }
    }
    if (bySeries.size > MAX_STANDING) throw httpError(400, `An order can have at most ${MAX_STANDING} standing orders`);
    const standingOrders = [...bySeries.values()];

    orderLimit.hit(req.ip); // the order is valid: from here on emails are sent

    const placedAt = new Date();
    const order = { reference: makeReference(placedAt), placedAt, items, standingOrders, total: centsTotal(items) };
    const customer = { name, email };

    // 1. The shop. If this fails the order would be lost, so tell the customer to retry.
    try {
      await sendStoreEmail(customer, order);
    } catch (err) {
      console.error(`Order ${order.reference}: could not email the shop: ${errorCode(err)}`);
      throw httpError(502, 'We could not send your order to the shop. Nothing was ordered. Please try again in a few minutes.');
    }

    // 2. The customer's copy. The shop already has the order, so a failure here is not fatal.
    let receiptSent = true;
    try {
      await sendCustomerEmail(customer, order);
    } catch (err) {
      receiptSent = false;
      console.error(`Order ${order.reference}: shop was emailed, customer copy failed: ${errorCode(err)}`);
    }

    // No customer details are logged: only the reference and counts.
    console.log(
      `Order ${order.reference}: ${items.length} item(s), ${standingOrders.length} standing order(s), receipt ${receiptSent ? 'sent' : 'NOT sent'}`
    );
    res.status(201).json({
      reference: order.reference,
      receipt_sent: receiptSent,
      items: items.map(({ id, title, quantity, unit_price }) => ({ id, title, quantity, unit_price })),
      standing_orders: standingOrders.map((s) => ({
        series_title: s.seriesTitle,
        series_key: s.seriesKey,
        starts_with_issue: s.startsWithIssue,
      })),
      total: order.total,
    });
  })
);

module.exports = router;
