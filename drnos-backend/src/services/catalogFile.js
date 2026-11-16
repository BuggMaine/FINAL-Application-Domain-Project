// Reads the distributor CSV from disk so the server can check every order against the real
// catalog (title and price come from here, never from the browser). Nothing is stored:
// the file is simply re-read when it changes.
//
// The CSV has NO header row; columns are read by position:
//   0 SKU, 1 issue number, 2 title, 8 price ("PI" or blank = price inquiry, no price yet)
// Each entry also gets "series" (see services/series.js): which series and issue it is, or null.
// Rows without a SKU or title are ignored, and if a SKU appears twice the last row wins.
// These are the same rules the front end's /api/catalog route uses.
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { parseSeries } = require('./series');

const DATA_DIR = path.resolve(__dirname, '../../data');

let cache = { file: null, mtimeMs: 0, items: new Map() };

function findCsv() {
  if (process.env.CATALOG_FILE) return path.resolve(process.env.CATALOG_FILE);
  const files = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter((f) => f.toLowerCase().endsWith('.csv')) : [];
  if (files.length === 0) throw new Error(`No .csv file found in ${DATA_DIR}`);
  return path.join(DATA_DIR, files.sort()[0]);
}

function cleanPrice(value) {
  const text = String(value ?? '').replace(/[$,]/g, '').trim();
  if (text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

/** @returns {Map<string, { sku: string, title: string, price: number | null, series: ReturnType<typeof parseSeries> }>} */
function getCatalog() {
  const file = findCsv();
  const { mtimeMs } = fs.statSync(file);
  if (cache.file === file && cache.mtimeMs === mtimeMs) return cache.items;

  const records = parse(fs.readFileSync(file, 'utf8'), {
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
    bom: true,
  });

  const items = new Map();
  for (const row of records) {
    const sku = String(row[0] ?? '').trim();
    const title = String(row[2] ?? '').trim();
    if (!sku || !title) continue;
    const issue = String(row[1] ?? '').trim();
    items.set(sku, { sku, title, price: cleanPrice(row[8]), series: parseSeries(title, issue) });
  }
  cache = { file, mtimeMs, items };
  return items;
}

module.exports = { getCatalog };
