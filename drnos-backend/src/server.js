// Entry point: starts the HTTP server.
require('dotenv').config({ quiet: true });
const app = require('./app');
const { getCatalog } = require('./services/catalogFile');
const { checkEmailSetup } = require('./services/emailService');

// Real mail (SMTP_HOST set): the login and the shop's address must be there, or orders would fail
// or go nowhere. Only the key NAMES are printed, never their values.
if (process.env.SMTP_HOST) {
  const missing = ['SMTP_USER', 'SMTP_PASS', 'STORE_EMAIL'].filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(`Missing in .env: ${missing.join(', ')}`);
    console.error('SMTP_HOST is set (real email), so these are required. Fill them in, or empty SMTP_HOST for test mode.');
    process.exit(1);
  }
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
  checkEmailSetup(); // logs one "Email: ..." line (login check for real mail); never throws
});
