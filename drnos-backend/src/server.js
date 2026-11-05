// Entry point: starts the HTTP server.
require('dotenv').config({ quiet: true });
const app = require('./app');

// Tokens cannot be signed without a secret, so refuse to start.
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing in .env');
  process.exit(1);
}

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`Dr No Comics API running on http://localhost:${PORT}`);
});
