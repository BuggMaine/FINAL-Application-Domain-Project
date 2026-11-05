// Creates all tables and indexes by running db/schema.sql.
// Usage: npm run db:setup   (safe to run repeatedly)
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');

async function main() {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  // A query without parameters may contain several statements.
  await pool.query(sql);

  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' ORDER BY table_name`
  );
  console.log('Schema applied. Tables:', rows.map((r) => r.table_name).join(', '));
}

main()
  .catch((err) => {
    console.error('Database setup failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
