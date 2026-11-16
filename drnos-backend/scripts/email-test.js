// npm run test:email
// Checks the real mail settings in .env: logs in to SMTP_HOST and sends ONE short test email to
// the shop (STORE_EMAIL) only. No customer address is used. Nothing is printed from .env
// (no user name, password or address): only "sent" or a plain reason.
require('dotenv').config({ quiet: true });
const { isRealEmail, describeSmtpError, sendShopTestEmail } = require('../src/services/emailService');

(async () => {
  if (!isRealEmail()) {
    console.log('SMTP_HOST is empty (test mode): there is no real mail server to test. Fill in the Gmail settings in .env first.');
    process.exit(1);
  }
  const missing = ['SMTP_USER', 'SMTP_PASS', 'STORE_EMAIL'].filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.log(`Missing in .env: ${missing.join(', ')}`);
    process.exit(1);
  }

  try {
    await sendShopTestEmail(); // the transporter logs in first; a bad login fails here
    console.log('Test email sent to the shop inbox');
  } catch (err) {
    console.log(`Test email NOT sent: ${describeSmtpError(err)}`);
    process.exit(1);
  }
})();
