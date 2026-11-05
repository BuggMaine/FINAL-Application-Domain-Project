// Public catalog routes: list/search comics, one comic, filter options, author picker.
// Only active comics (is_active = TRUE) are ever returned here.
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { httpError, parsePositiveInt } = require('../utils/validation');
const {
  MAX_LIMIT,
  escapeLike,
  readTextParam,
  readPositiveIntParam,
  parseCatalogQuery,
  listComics,
} = require('../utils/catalogQuery');

const router = express.Router();

// Every catalog column except staff_id (internal).
const PUBLIC_COLUMNS = `catalog_id, sku, title, issue_number, author, artist, publisher,
  category, description, price, cover_image_url, is_active, created_at`;

// GET /api/comics?search=&author=&publisher=&category=&page=1&limit=24
router.get('/comics', asyncHandler(async (req, res) => {
  const filters = parseCatalogQuery(req.query);
  res.json(await listComics(filters, PUBLIC_COLUMNS)); // active comics only
}));

// GET /api/comics/:id
router.get('/comics/:id', asyncHandler(async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (id === null) throw httpError(400, 'Comic id must be a positive whole number');

  const { rows } = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM catalog WHERE catalog_id = $1 AND is_active = TRUE`,
    [id]
  );
  if (rows.length === 0) throw httpError(404, 'Comic not found');
  res.json(rows[0]);
}));

// GET /api/filters  ->  { publishers: [...], categories: [...] }
router.get('/filters', asyncHandler(async (req, res) => {
  const publishers = await pool.query(
    `SELECT DISTINCT publisher FROM catalog
     WHERE is_active = TRUE AND publisher IS NOT NULL
     ORDER BY publisher`
  );
  const categories = await pool.query(
    `SELECT DISTINCT category FROM catalog
     WHERE is_active = TRUE
     ORDER BY category`
  );
  res.json({
    publishers: publishers.rows.map((r) => r.publisher),
    categories: categories.rows.map((r) => r.category),
  });
}));

// GET /api/authors?search=moore&limit=20  ->  { authors: ["Alan Moore", ...] }
// The author column can hold several names ("Todd McFarlane, Frank Miller, Alan Moore"),
// so it is split on commas and each name is listed once.
router.get('/authors', asyncHandler(async (req, res) => {
  const search = readTextParam(req.query, 'search');
  const limit = Math.min(readPositiveIntParam(req.query, 'limit', 20), MAX_LIMIT);
  const pattern = search ? `%${escapeLike(search)}%` : '%';

  // MIN(name) + GROUP BY LOWER(name) lists "Alan Moore" and "ALAN MOORE" only once.
  const { rows } = await pool.query(
    `SELECT MIN(name) AS name
     FROM (
       SELECT TRIM(part) AS name
       FROM catalog, unnest(string_to_array(author, ',')) AS part
       WHERE is_active = TRUE
     ) AS names
     WHERE name <> '' AND name ILIKE $1 ESCAPE '\\'
     GROUP BY LOWER(name)
     ORDER BY LOWER(name)
     LIMIT $2`,
    [pattern, limit]
  );
  res.json({ authors: rows.map((r) => r.name) });
}));

module.exports = router;
