// Entry point: starts the HTTP server.
require('dotenv').config({ quiet: true });
const app = require('./app');
const { getCatalog } = require('./services/catalogFile');

// With a real mail server the shop's address must be set, or orders would go nowhere.
if (process.env.SMTP_HOST && !process.env.STORE_EMAIL) {
  console.error('STORE_EMAIL is missing in .env (the address that receives the orders)');
  process.exit(1);
}

// Fail early if the catalog file is missing or unreadable.
try {
  console.log(`Catalog: ${getCatalog().size} items loaded from the CSV`);
} catch (err) {
  console.error(`Cannot read the catalog CSV: ${err.message}`);
  process.exit(1);
}

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`Dr No Comics API running on http://localhost:${PORT}`);
});
