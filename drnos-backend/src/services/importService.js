// Imports a distributor CSV file into the catalog table.
// Used by BOTH the CLI (scripts/import-csv.js) and the admin upload endpoint.
//
// The CSV has NO header row, so columns are read by position.
// New SKUs are inserted, existing SKUs are updated (upsert on sku).
// The whole import runs in one transaction: either every row is saved or none.
const { parse } = require('csv-parse/sync');
const pool = require('../config/db');
const { normalizeCategory } = require('../utils/comicInput');

// Column positions (0-based) in the distributor CSV.
const COL = {
  SKU: 0,
  ISSUE: 1,
  TITLE: 2,
  WRITER: 3,
  ARTIST: 4,
  CATEGORY: 5,
  PUBLISHER: 6,
  DESCRIPTION: 7,
  PRICE: 8,
  IMAGE: 9,
};

// ---- Cleaning helpers ----

// Trim text; empty (or missing) becomes null.
function cleanText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

// Empty becomes 'Uncategorized'. ALL CAPS (e.g. "BOOK") becomes "Book".
// Same rule as for comics the admin adds by hand.
function cleanCategory(value) {
  return normalizeCategory(cleanText(value));
}

// Turns text into a number, or null if it is empty or not a number.
function toNumberOrNull(text) {
  if (text === null || text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

// "$1,299.99" -> 1299.99. "PI" (price on request) or blank -> null.
function cleanPrice(value) {
  const text = cleanText(value);
  if (!text) return null;
  return toNumberOrNull(text.replace(/[$,]/g, '').trim());
}

function cleanIssueNumber(value) {
  return toNumberOrNull(cleanText(value));
}

// The image column holds an HTML tag such as:
//   <img src=%%%https://.../1126AZ0486.jpg%%% alt=%%%No Image Available%%% ...>
// Take the value after src=, delimited by %%% (or by normal " or ' quotes).
function extractCoverUrl(value) {
  const text = cleanText(value);
  if (!text) return null;
  const match = text.match(/src\s*=\s*(%%%|"|')(.*?)\1/i);
  return match ? cleanText(match[2]) : null;
}

// ---- Steps of the import ----

function parseCsv(input) {
  try {
    return parse(input, {
      relax_quotes: true,
      relax_column_count: true,
      skip_empty_lines: true,
      bom: true,
    });
  } catch (err) {
    const error = new Error(`Could not read the CSV file: ${err.message}`);
    error.status = 400; // bad file from the user, not a server problem
    throw error;
  }
}

// Cleans every record and decides which ones to import.
// Returns { comics, skippedRows }. "row" is the record's position in the file (first row = 1).
function prepareComics(records) {
  const skippedRows = [];
  const comicsBySku = new Map(); // last occurrence of a SKU wins

  records.forEach((record, index) => {
    const row = index + 1;
    const sku = cleanText(record[COL.SKU]);
    const title = cleanText(record[COL.TITLE]);

    if (!sku) {
      skippedRows.push({ row, reason: 'missing SKU' });
      return;
    }
    if (!title) {
      skippedRows.push({ row, reason: 'missing title' });
      return;
    }

    const earlier = comicsBySku.get(sku);
    if (earlier) {
      skippedRows.push({ row: earlier.row, reason: 'duplicate SKU in file' });
    }

    comicsBySku.set(sku, {
      row,
      sku,
      title,
      issue_number: cleanIssueNumber(record[COL.ISSUE]),
      author: cleanText(record[COL.WRITER]),
      artist: cleanText(record[COL.ARTIST]),
      category: cleanCategory(record[COL.CATEGORY]),
      publisher: cleanText(record[COL.PUBLISHER]),
      description: cleanText(record[COL.DESCRIPTION]),
      price: cleanPrice(record[COL.PRICE]),
      cover_image_url: extractCoverUrl(record[COL.IMAGE]),
    });
  });

  skippedRows.sort((a, b) => a.row - b.row);
  return { comics: [...comicsBySku.values()], skippedRows };
}

async function findAdminStaffId(client) {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const { rows } = await client.query('SELECT staff_id FROM staff WHERE email = $1', [email]);
  if (rows.length === 0) {
    throw new Error(`Admin ${email} not found in staff table. Run "npm run seed:admin" first.`);
  }
  return rows[0].staff_id;
}

// On conflict, refresh the distributor fields but keep is_active (a comic the
// admin hid stays hidden), created_at and staff_id unchanged.
// xmax = 0 is true when the row was inserted, false when it was updated.
const UPSERT_SQL = `
  INSERT INTO catalog
    (staff_id, sku, title, issue_number, author, artist, publisher,
     category, description, price, cover_image_url)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  ON CONFLICT (sku) DO UPDATE SET
    title           = EXCLUDED.title,
    issue_number    = EXCLUDED.issue_number,
    author          = EXCLUDED.author,
    artist          = EXCLUDED.artist,
    publisher       = EXCLUDED.publisher,
    category        = EXCLUDED.category,
    description     = EXCLUDED.description,
    price           = EXCLUDED.price,
    cover_image_url = EXCLUDED.cover_image_url
  RETURNING (xmax = 0) AS inserted`;

// PostgreSQL error codes caused by bad values in the file:
// 22001 = text too long for its column, 22003 = number too large for its column.
const BAD_DATA_ERRORS = ['22001', '22003'];

/**
 * Imports a distributor CSV.
 * @param {Buffer|string} input  the file contents
 * @param {{ staffId?: number }} options  staffId of the admin doing the import
 *        (looked up by ADMIN_EMAIL if not given)
 * @returns {Promise<{ added, updated, skipped, skipped_rows }>}
 */
async function importCsv(input, options = {}) {
  const records = parseCsv(input);
  const { comics, skippedRows } = prepareComics(records);

  let added = 0;
  let updated = 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const staffId = options.staffId || (await findAdminStaffId(client));

    for (const c of comics) {
      let rows;
      try {
        ({ rows } = await client.query(UPSERT_SQL, [
          staffId, c.sku, c.title, c.issue_number, c.author, c.artist, c.publisher,
          c.category, c.description, c.price, c.cover_image_url,
        ]));
      } catch (err) {
        // Say which row failed. Bad data in the file (e.g. a value too long for its
        // column) is the uploader's problem -> 400. The whole import is rolled back below.
        err.message = `Row ${c.row} (SKU ${c.sku}): ${err.message}. Nothing was imported.`;
        if (BAD_DATA_ERRORS.includes(err.code)) err.status = 400;
        throw err;
      }
      if (rows[0].inserted) added++;
      else updated++;
    }

    await client.query('COMMIT');
  } catch (err) {
    // If ROLLBACK also fails (e.g. the connection dropped), still report the original error.
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  return {
    added,
    updated,
    skipped: skippedRows.length,
    skipped_rows: skippedRows,
  };
}

module.exports = { importCsv };
