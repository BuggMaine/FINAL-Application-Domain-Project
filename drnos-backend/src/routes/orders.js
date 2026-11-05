// Customer order routes: place an order, list my orders.
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const { httpError, parsePositiveInt } = require('../utils/validation');
const { sendOrderConfirmation } = require('../services/emailService');
const { attachItems } = require('../utils/orderItems');

const router = express.Router();

const MAX_QUANTITY = 99;

// Checks the request items and merges duplicate catalog_ids by adding their quantities.
// Returns [{ catalog_id, quantity }] in the order the comics first appeared.
function validateAndMergeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw httpError(400, 'items must be a non-empty array');
  }

  const merged = new Map(); // catalog_id -> quantity
  items.forEach((item, i) => {
    if (!item || typeof item !== 'object') throw httpError(400, `items[${i}] must be an object`);

    const catalogId = parsePositiveInt(item.catalog_id);
    if (catalogId === null) throw httpError(400, `items[${i}].catalog_id must be a positive whole number`);

    const quantity = parsePositiveInt(item.quantity);
    if (quantity === null || quantity > MAX_QUANTITY) {
      throw httpError(400, `items[${i}].quantity must be a whole number from 1 to ${MAX_QUANTITY}`);
    }

    merged.set(catalogId, (merged.get(catalogId) || 0) + quantity);
  });

  for (const [catalogId, quantity] of merged) {
    if (quantity > MAX_QUANTITY) {
      throw httpError(400, `Total quantity for catalog_id ${catalogId} must be at most ${MAX_QUANTITY}`);
    }
  }

  return [...merged].map(([catalog_id, quantity]) => ({ catalog_id, quantity }));
}

// POST /api/orders   body: { items: [{ catalog_id, quantity }] }
router.post('/', authenticate, requireRole('customer'), asyncHandler(async (req, res) => {
  const requestedItems = validateAndMergeItems(req.body && req.body.items);

  const customerResult = await pool.query('SELECT cus_id, name, email FROM customer WHERE cus_id = $1', [req.user.id]);
  if (customerResult.rows.length === 0) throw httpError(401, 'Account not found, please log in again');
  const customer = customerResult.rows[0];

  // ---- Save the order in ONE transaction ----
  const client = await pool.connect();
  let order;
  let items;
  try {
    await client.query('BEGIN');

    // Look up all requested comics at once.
    const ids = requestedItems.map((item) => item.catalog_id);
    const comicsResult = await client.query(
      `SELECT catalog_id, title, issue_number, price, cover_image_url, is_active
       FROM catalog WHERE catalog_id = ANY($1::int[])`,
      [ids]
    );
    const comics = new Map(comicsResult.rows.map((c) => [c.catalog_id, c]));

    const unknownIds = ids.filter((id) => !comics.has(id));
    if (unknownIds.length > 0) throw httpError(400, `Comic not found: catalog_id ${unknownIds.join(', ')}`);

    const hiddenIds = ids.filter((id) => !comics.get(id).is_active);
    if (hiddenIds.length > 0) throw httpError(400, `Comic no longer available: catalog_id ${hiddenIds.join(', ')}`);

    const orderResult = await client.query(
      `INSERT INTO orders (cus_id) VALUES ($1)
       RETURNING order_id, cus_id, order_date, status, receipt_sent`,
      [customer.cus_id]
    );
    order = orderResult.rows[0];

    // unit_price = the comic's price right now (null if price on request).
    items = [];
    for (const { catalog_id, quantity } of requestedItems) {
      const comic = comics.get(catalog_id);
      const itemResult = await client.query(
        `INSERT INTO order_item (order_id, catalog_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)
         RETURNING order_item_id`,
        [order.order_id, catalog_id, quantity, comic.price]
      );
      items.push({
        order_item_id: itemResult.rows[0].order_item_id,
        catalog_id,
        title: comic.title,
        issue_number: comic.issue_number,
        quantity,
        unit_price: comic.price,
        cover_image_url: comic.cover_image_url,
      });
    }

    await client.query('COMMIT');
  } catch (err) {
    // If ROLLBACK also fails (e.g. the connection dropped), still report the original error.
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  // ---- After the commit: send the email. A failure here never fails the order. ----
  try {
    await sendOrderConfirmation(customer, order, items);
    await pool.query('UPDATE orders SET receipt_sent = TRUE WHERE order_id = $1', [order.order_id]);
    order.receipt_sent = true;
  } catch (err) {
    // Some network errors (AggregateError) have an empty message and list the reasons in err.errors.
    const reason = err.message || (err.errors || []).map((e) => e.message).join('; ') || err.code;
    console.error(`Order #${order.order_id} saved, but the confirmation email failed: ${reason}`);
  }

  res.status(201).json({ ...order, items });
}));

// GET /api/orders/mine  - the logged-in customer's orders, newest first, each with its items.
router.get('/mine', authenticate, requireRole('customer'), asyncHandler(async (req, res) => {
  const ordersResult = await pool.query(
    `SELECT order_id, cus_id, order_date, status, receipt_sent
     FROM orders WHERE cus_id = $1
     ORDER BY order_date DESC, order_id DESC`,
    [req.user.id]
  );
  res.json(await attachItems(ordersResult.rows));
}));

module.exports = router;
