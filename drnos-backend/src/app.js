// Builds the Express app: middleware, routes and the central error handler.
// server.js starts it; keeping them separate makes the app easier to test.
require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const ordersRoutes = require('./routes/orders');
const standingOrdersRoutes = require('./routes/standingOrders');
const { isRealEmail } = require('./services/emailService');

const app = express();
app.disable('x-powered-by'); // do not advertise which framework the server uses

// Only the front end may call this API from a browser.
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json({ limit: '50kb' })); // an order is tiny

// ---- Routes ----
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', email: isRealEmail() ? 'real' : 'test' }); // no addresses
});

app.use('/api/orders', ordersRoutes);
app.use('/api/standing-orders', standingOrdersRoutes); // POST /api/standing-orders/cancel

// Unknown routes
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ---- Central error handler ----
// Every error ends up here (route handlers are wrapped with asyncHandler).
// An error can carry a "status" (e.g. 400) to send a specific code to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Bad JSON in the request body (thrown by express.json())
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large' });
  }

  const status = err.status || 500;
  if (status >= 500 && status !== 502) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }
  res.status(status).json({ error: err.message });
});

module.exports = app;
