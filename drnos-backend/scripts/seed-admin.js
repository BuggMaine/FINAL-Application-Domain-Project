// Creates the admin (shop owner) in the staff table from ADMIN_NAME, ADMIN_EMAIL
// and ADMIN_PASSWORD in .env. If that email already exists, the name and password
// hash are updated instead, so this is safe to run repeatedly.
// Usage: npm run seed:admin
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function main() {
  const name = (process.env.ADMIN_NAME || '').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!name || !email || !password) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD must all be set in .env');
  }
  if (password.length < 6) {
    throw new Error('ADMIN_PASSWORD must be at least 6 characters');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // xmax = 0 means the row was newly inserted (not updated).
  const { rows } = await pool.query(
    `INSERT INTO staff (name, email, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
     RETURNING staff_id, (xmax = 0) AS inserted`,
    [name, email, passwordHash]
  );

  const { staff_id, inserted } = rows[0];
  console.log(`Admin ${inserted ? 'created' : 'updated'}: ${email} (staff_id ${staff_id})`);
}

main()
  .catch((err) => {
    console.error('Admin seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
