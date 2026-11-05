// Admin order routes: list orders with customer details, change an order's status.
// Every route here requires an admin token.
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const { httpError, parsePositiveInt } = require('../utils/validation');
const { attachItems } = require('../utils/orderItems');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

const STATUSES = ['pending', 'contacted', 'completed']; // same as the CHECK in db/schema.sql

// Each order with the customer's name and email (the shop contacts customers by email).
const ORDER_SELECT = `
  SELECT o.order_id, o.cus_id, c.name AS customer_name, c.email AS customer_email,
         o.order_date, o.status, o.receipt_sent
  FROM orders o
  JOIN customer c ON c.cus_id = o.cus_id`;

// GET /api/admin/orders?status=pending|contacted|completed|all  (default: pending)
router.get('/', asyncHandler(async (req, res) => {
  const status = req.query.status === undefined ? 'pending' : req.query.status;
  if (status !== 'all' && !STATUSES.includes(status)) {
    throw httpError(400, `status must be one of: ${STATUSES.join(', ')}, all`);
  }

  const { rows } = status === 'all'
    ? await pool.query(`${ORDER_SELECT} ORDER BY o.order_date DESC, o.order_id DESC`)
    : await pool.query(`${ORDER_SELECT} WHERE o.status = $1 ORDER BY o.order_date DESC, o.order_id DESC`, [status]);

  res.json(await attachItems(rows));
}));

// PATCH /api/admin/orders/:id/status   body: { status }
router.patch('/:id/status', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (id === null) throw httpError(400, 'Order id must be a positive whole number');

  const status = req.body && req.body.status;
  if (!STATUSES.includes(status)) {
    throw httpError(400, `status must be one of: ${STATUSES.join(', ')}`);
  }

  const updated = await pool.query('UPDATE orders SET status = $1 WHERE order_id = $2', [status, id]);
  if (updated.rowCount === 0) throw httpError(404, 'Order not found');

  // Return the order in the same shape as the list.
  const { rows } = await pool.query(`${ORDER_SELECT} WHERE o.order_id = $1`, [id]);
  const [order] = await attachItems(rows);
  res.json(order);
}));

module.exports = router;
