// Reads the distributor CSV from disk so the server can check every order against the real
// catalog (title and price come from here, never from the browser). Nothing is stored:
// the file is simply re-read when it changes.
//
// The CSV has NO header row; columns are read by position:
//   0 SKU, 1 title, 9 price ("PI" or blank = price inquiry, no price yet)
// Rows without a SKU or title are ignored, and if a SKU appears twice the last row wins.
// These are the same rules the website and php/orders.php use (the column list is in app/data/catalog.ts).
//
// This Node server is only for developing on your own computer. On Buck's website orders are sent by php/orders.php.
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

const PUBLIC_DIR = path.resolve(__dirname, '../../../public/Catalogs'); // the catalogs the website shows
const DATA_DIR = path.resolve(__dirname, '../../data');

let cache = { file: null, mtimeMs: 0, items: new Map() };

function findCsv() {
  if (process.env.CATALOG_FILE) return path.resolve(process.env.CATALOG_FILE);
  // The newest .csv in the website's public folder, else in data/
  for (const dir of [PUBLIC_DIR, DATA_DIR]) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.csv') && !['catalog-links.csv', 'featured.csv'].includes(f.toLowerCase())) // the web links and the featured picks are not catalogs
      .map((f) => path.join(dir, f))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (files.length > 0) return files[0];
  }
  throw new Error(`No .csv file found in ${PUBLIC_DIR} or ${DATA_DIR}`);
}

function cleanPrice(value) {
  const text = String(value ?? '').replace(/[$,]/g, '').trim();
  if (text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

/** @returns {Map<string, { sku: string, title: string, price: number | null }>} */
function getCatalog() {
  const file = findCsv();
  const { mtimeMs } = fs.statSync(file);
  if (cache.file === file && cache.mtimeMs === mtimeMs) return cache.items;

  // A tab-separated export has no quoting (see app/data/catalog.ts); a comma-separated one may.
  const text = fs.readFileSync(file, 'utf8');
  const firstLine = text.slice(0, 20000).split(/\r\n|\r|\n/)[0] || '';
  const tabbed = (firstLine.match(/\t/g) || []).length >= 5;
  const records = parse(text, {
    ...(tabbed ? { delimiter: '\t', quote: false } : { relax_quotes: true }),
    relax_column_count: true,
    skip_empty_lines: true,
    bom: true,
  });

  const items = new Map();
  for (const row of records) {
    const sku = String(row[0] ?? '').trim();
    const title = String(row[1] ?? '').trim(); // column positions of Buck's CSV: see app/data/catalog.ts
    if (!sku || !title) continue;
    items.set(sku, { sku, title, price: cleanPrice(row[9]) });
  }
  cache = { file, mtimeMs, items };
  return items;
}

module.exports = { getCatalog };
