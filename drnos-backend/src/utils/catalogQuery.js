// Shared helpers for listing comics with filters and pagination.
// Used by the public catalog (/api/comics) and the admin catalog (/api/admin/comics).
const pool = require('../config/db');
const { httpError, parsePositiveInt } = require('./validation');

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 100;

// Escapes the LIKE wildcards % and _ (and the escape character \ itself),
// so a search for "100%" matches the text "100%" and not "100 anything".
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (ch) => '\\' + ch);
}

// Reads an optional text filter from the query string.
// Returns the trimmed text, or null if it was not given or is empty.
function readTextParam(query, name) {
  const value = query[name];
  if (value === undefined) return null;
  if (typeof value !== 'string') {
    throw httpError(400, `${name} must be a single text value`);
  }
  const text = value.trim();
  return text === '' ? null : text;
}

// Reads an optional page/limit number. Not given -> defaultValue.
function readPositiveIntParam(query, name, defaultValue) {
  const value = query[name];
  if (value === undefined || value === '') return defaultValue;
  const number = parsePositiveInt(value);
  if (number === null) throw httpError(400, `${name} must be a whole number of 1 or more`);
  return number;
}

// Validates the catalog query string. Throws a 400 error for bad values.
function parseCatalogQuery(query) {
  return {
    search: readTextParam(query, 'search'),
    author: readTextParam(query, 'author'),
    publisher: readTextParam(query, 'publisher'),
    category: readTextParam(query, 'category'),
    page: readPositiveIntParam(query, 'page', 1),
    // A limit above the maximum is lowered to the maximum.
    limit: Math.min(readPositiveIntParam(query, 'limit', DEFAULT_LIMIT), MAX_LIMIT),
  };
}

// Builds a parameterized WHERE clause from the filters.
// Returns { whereSql, params } e.g. { whereSql: 'WHERE is_active AND title ILIKE $1', params: ['%bat%'] }
function buildCatalogWhere(filters, { includeInactive = false } = {}) {
  const conditions = [];
  const params = [];

  // Adds a condition; "?" in the SQL is replaced by the next $n placeholder.
  function add(sql, value) {
    params.push(value);
    conditions.push(sql.replace('?', `$${params.length}`));
  }

  if (!includeInactive) conditions.push('is_active = TRUE');
  if (filters.search) add(`title ILIKE ? ESCAPE '\\'`, `%${escapeLike(filters.search)}%`);
  if (filters.author) add(`author ILIKE ? ESCAPE '\\'`, `%${escapeLike(filters.author)}%`);
  if (filters.publisher) add('LOWER(publisher) = LOWER(?)', filters.publisher);
  if (filters.category) add('LOWER(category) = LOWER(?)', filters.category);

  const whereSql = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  return { whereSql, params };
}

// catalog_id is the final tie-breaker so pages never overlap or skip rows.
const CATALOG_ORDER_BY = 'ORDER BY title ASC, issue_number ASC, catalog_id ASC';

/**
 * Runs a filtered, paginated catalog query.
 * @param filters  result of parseCatalogQuery
 * @param columns  SQL column list to select (public routes leave out staff_id)
 * @returns {{ data, page, limit, total, totalPages }}  the list response shape
 */
async function listComics(filters, columns, { includeInactive = false } = {}) {
  const { whereSql, params } = buildCatalogWhere(filters, { includeInactive });

  const countResult = await pool.query(`SELECT COUNT(*)::int AS total FROM catalog ${whereSql}`, params);
  const total = countResult.rows[0].total;

  const offset = (filters.page - 1) * filters.limit;
  const n = params.length;
  const dataResult = await pool.query(
    `SELECT ${columns} FROM catalog ${whereSql}
     ${CATALOG_ORDER_BY}
     LIMIT $${n + 1} OFFSET $${n + 2}`,
    [...params, filters.limit, offset]
  );

  return {
    data: dataResult.rows,
    page: filters.page,
    limit: filters.limit,
    total,
    totalPages: Math.ceil(total / filters.limit),
  };
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  escapeLike,
  readTextParam,
  readPositiveIntParam,
  parseCatalogQuery,
  listComics,
};
