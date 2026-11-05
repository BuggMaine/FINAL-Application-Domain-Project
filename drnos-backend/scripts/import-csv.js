// Imports a distributor CSV into the catalog from the command line.
// Usage:
//   npm run import:csv                      (imports data/NOV26_App.csv)
//   npm run import:csv -- path/to/file.csv  (imports another file)
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');
const { importCsv } = require('../src/services/importService');

const DEFAULT_FILE = path.join(__dirname, '..', 'data', 'NOV26_App.csv');

async function main() {
  const filePath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_FILE;
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  console.log(`Importing ${filePath} ...`);
  const result = await importCsv(fs.readFileSync(filePath));

  console.log(`Added:   ${result.added}`);
  console.log(`Updated: ${result.updated}`);
  console.log(`Skipped: ${result.skipped}`);
  for (const s of result.skipped_rows) {
    console.log(`  row ${s.row}: ${s.reason}`);
  }
}

main()
  .catch((err) => {
    console.error('Import failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
