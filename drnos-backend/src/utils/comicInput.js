// Validates the comic fields an admin sends when adding (POST) or editing (PUT) a comic.
const { httpError } = require('./validation');

const MAX_PRICE = 999999.99; // NUMERIC(8,2)

// Text columns and their maximum length (null = no limit, TEXT column).
const TEXT_FIELDS = {
  sku: 30,
  title: 300,
  author: 200,
  artist: 200,
  publisher: 150,
  category: 50,
  description: null,
  cover_image_url: null,
};
const REQUIRED_FIELDS = ['sku', 'title'];

// Every field an admin may set. Anything else in the body (catalog_id, staff_id, ...) is ignored.
const EDITABLE_FIELDS = [...Object.keys(TEXT_FIELDS), 'issue_number', 'price', 'is_active'];

function cleanTextField(name, value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw httpError(400, `${name} must be text`);
  const text = value.trim();
  const maxLength = TEXT_FIELDS[name];
  if (maxLength && text.length > maxLength) {
    throw httpError(400, `${name} must be at most ${maxLength} characters`);
  }
  return text === '' ? null : text;
}

// Empty becomes 'Uncategorized'. ALL CAPS (e.g. "BOOK") becomes "Book".
// Used for admin input and by the CSV import, so both store categories the same way.
function normalizeCategory(text) {
  if (!text) return 'Uncategorized';
  const isAllCaps = text === text.toUpperCase() && text !== text.toLowerCase();
  if (isAllCaps) {
    // Capitalise the first letter of each word: "NEW COMIC" -> "New Comic"
    return text.toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
  }
  return text;
}

// A plain decimal number such as 4, 4.99 or -2. No hex (0x10), no exponent (1e3).
const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

// Accepts a number or numeric text ("4.99"). Empty, spaces only or null -> null.
// maxDecimals: reject more decimal places than the column stores (instead of silent rounding).
function cleanNumberField(name, value, { maxDecimals } = {}) {
  if (value === null || value === undefined) return null;

  let text;
  if (typeof value === 'number' && Number.isFinite(value)) {
    text = String(value); // very small or large numbers become "1e-9" and are rejected below
  } else if (typeof value === 'string') {
    text = value.trim();
    if (text === '') return null;
  } else {
    throw httpError(400, `${name} must be a number`);
  }

  if (!DECIMAL_PATTERN.test(text)) throw httpError(400, `${name} must be a number`);

  const decimals = (text.split('.')[1] || '').length;
  if (maxDecimals !== undefined && decimals > maxDecimals) {
    throw httpError(400, `${name} can have at most ${maxDecimals} decimal places`);
  }
  return Number(text);
}

/**
 * Validates and cleans comic fields.
 * partial = false (POST): sku and title are required, missing fields get defaults.
 * partial = true  (PUT):  only the fields present in the body are returned.
 * Returns an object { column: value } ready to save.
 */
function parseComicInput(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'Request body must be a JSON object');
  }

  const result = {};
  for (const field of EDITABLE_FIELDS) {
    // On PUT, a field that is not sent is left unchanged.
    if (partial && !(field in body)) continue;
    const value = body[field];

    if (field in TEXT_FIELDS) {
      result[field] = cleanTextField(field, value);
    } else if (field === 'price') {
      const price = cleanNumberField('price', value, { maxDecimals: 2 }); // NUMERIC(8,2)
      if (price !== null && (price <= 0 || price > MAX_PRICE)) {
        throw httpError(400, `price must be a positive number up to ${MAX_PRICE}, or empty for price on request`);
      }
      result.price = price;
    } else if (field === 'issue_number') {
      const issue = cleanNumberField('issue_number', value);
      if (issue !== null && issue < 0) throw httpError(400, 'issue_number cannot be negative');
      result.issue_number = issue;
    } else if (field === 'is_active') {
      if (value === undefined && !partial) continue; // POST: database default (true)
      if (typeof value !== 'boolean') throw httpError(400, 'is_active must be true or false');
      result.is_active = value;
    }
  }

  // On POST every text field is in result, so a missing sku/title shows up here as null.
  for (const field of REQUIRED_FIELDS) {
    if (field in result && result[field] === null) throw httpError(400, `${field} is required`);
  }

  // SKUs are stored in uppercase, like the distributor CSV (1126AZ0486), so "1126az0486"
  // cannot create a second copy of a comic that already exists.
  if (result.sku) result.sku = result.sku.toUpperCase();

  // category can never be empty (NOT NULL column) and follows the same rule as the CSV import.
  if ('category' in result) result.category = normalizeCategory(result.category);

  return result;
}

module.exports = { parseComicInput, normalizeCategory };
