// One shared PostgreSQL connection pool for the whole app.
// Use pool.query(...) for single queries, or pool.connect() for transactions.
require('dotenv').config({ quiet: true });
const { Pool, types } = require('pg');

// pg returns NUMERIC columns (price, issue_number, unit_price) as strings by default.
// Return them as JavaScript numbers instead, so the API sends "price": 29.99.
// (NULL values never reach this parser; they stay null.)
const NUMERIC_TYPE_ID = 1700;
types.setTypeParser(NUMERIC_TYPE_ID, (value) => parseFloat(value));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// An idle client lost its connection (for example, the database restarted).
// Log it so the server does not crash.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

module.exports = pool;
