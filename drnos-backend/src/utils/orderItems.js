// Loads the items of several orders in ONE query and attaches them to each order.
// Used by the customer's "my orders" page and by the admin orders list.
const pool = require('../config/db');

// orders: array of rows that each have order_id.
// Returns the same orders, each with an "items" array.
async function attachItems(orders) {
  if (orders.length === 0) return [];

  // Hidden (inactive) comics are still shown: they are part of the order history.
  const { rows } = await pool.query(
    `SELECT oi.order_id, oi.order_item_id, oi.catalog_id, c.title, c.issue_number,
            oi.quantity, oi.unit_price, c.cover_image_url
     FROM order_item oi
     JOIN catalog c ON c.catalog_id = oi.catalog_id
     WHERE oi.order_id = ANY($1::int[])
     ORDER BY oi.order_item_id`,
    [orders.map((o) => o.order_id)]
  );

  const itemsByOrder = new Map(orders.map((o) => [o.order_id, []]));
  for (const { order_id, ...item } of rows) {
    itemsByOrder.get(order_id).push(item);
  }

  return orders.map((o) => ({ ...o, items: itemsByOrder.get(o.order_id) }));
}

module.exports = { attachItems };
