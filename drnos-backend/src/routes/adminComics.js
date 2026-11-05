// Admin catalog management: list (including hidden comics), view, add, edit, soft delete,
// and bulk import of a distributor CSV. Every route here requires an admin token.
const express = require('express');
const multer = require('multer');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const { httpError, parsePositiveInt } = require('../utils/validation');
const { parseCatalogQuery, listComics } = require('../utils/catalogQuery');
const { parseComicInput } = require('../utils/comicInput');
const { importCsv } = require('../services/importService');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

const ADMIN_COLUMNS = `catalog_id, staff_id, sku, title, issue_number, author, artist, publisher,
  category, description, price, cover_image_url, is_active, created_at`;

// PostgreSQL error codes
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

function readComicId(req) {
  const id = parsePositiveInt(req.params.id);
  if (id === null) throw httpError(400, 'Comic id must be a positive whole number');
  return id;
}

// Turns a duplicate-sku database error into a 409.
function rethrowDuplicateSku(err) {
  if (err.code === UNIQUE_VIOLATION) throw httpError(409, 'A comic with this SKU already exists');
  throw err;
}

// GET /api/admin/comics  - same filters as the public list, plus include_inactive=true
router.get('/', asyncHandler(async (req, res) => {
  const filters = parseCatalogQuery(req.query);
  const includeInactive = req.query.include_inactive;
  if (includeInactive !== undefined && includeInactive !== 'true' && includeInactive !== 'false') {
    throw httpError(400, 'include_inactive must be true or false');
  }
  res.json(await listComics(filters, ADMIN_COLUMNS, { includeInactive: includeInactive === 'true' }));
}));

// GET /api/admin/comics/:id  - active or hidden
router.get('/:id', asyncHandler(async (req, res) => {
  const id = readComicId(req);
  const { rows } = await pool.query(`SELECT ${ADMIN_COLUMNS} FROM catalog WHERE catalog_id = $1`, [id]);
  if (rows.length === 0) throw httpError(404, 'Comic not found');
  res.json(rows[0]);
}));

// POST /api/admin/comics  - add one comic
router.post('/', asyncHandler(async (req, res) => {
  const comic = parseComicInput(req.body);
  comic.staff_id = req.user.id; // the logged-in admin

  // Column names come from our own whitelist (parseComicInput); values are parameters.
  const columns = Object.keys(comic);
  const placeholders = columns.map((_, i) => `$${i + 1}`);

  try {
    const { rows } = await pool.query(
      `INSERT INTO catalog (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING ${ADMIN_COLUMNS}`,
      Object.values(comic)
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    // The token's staff_id no longer exists (e.g. the database was rebuilt after the token was issued).
    if (err.code === FOREIGN_KEY_VIOLATION) throw httpError(401, 'Admin account not found, please log in again');
    rethrowDuplicateSku(err);
  }
}));

// PUT /api/admin/comics/:id  - update only the fields that are sent
router.put('/:id', asyncHandler(async (req, res) => {
  const id = readComicId(req);
  const changes = parseComicInput(req.body, { partial: true });

  const columns = Object.keys(changes);
  if (columns.length === 0) throw httpError(400, 'No fields to update');

  const setSql = columns.map((column, i) => `${column} = $${i + 1}`).join(', ');
  try {
    const { rows } = await pool.query(
      `UPDATE catalog SET ${setSql}
       WHERE catalog_id = $${columns.length + 1}
       RETURNING ${ADMIN_COLUMNS}`,
      [...Object.values(changes), id]
    );
    if (rows.length === 0) throw httpError(404, 'Comic not found');
    res.json(rows[0]);
  } catch (err) {
    rethrowDuplicateSku(err);
  }
}));

// DELETE /api/admin/comics/:id  - soft delete: hide the comic, never remove the row
// (old orders still point to it).
router.delete('/:id', asyncHandler(async (req, res) => {
  const id = readComicId(req);
  const { rows } = await pool.query(
    `UPDATE catalog SET is_active = FALSE WHERE catalog_id = $1 RETURNING ${ADMIN_COLUMNS}`,
    [id]
  );
  if (rows.length === 0) throw httpError(404, 'Comic not found');
  res.json(rows[0]);
}));

// ---- CSV import ----

const MAX_UPLOAD_MB = 10;

// Keep the uploaded file in memory (req.file.buffer); nothing is written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    // Check the file name, not the type: browsers report CSV files differently
    // (text/csv, application/vnd.ms-excel, ...).
    if (!/\.csv$/i.test(file.originalname)) {
      return cb(httpError(400, 'Only .csv files can be uploaded'));
    }
    cb(null, true);
  },
});

// Runs multer and turns its errors into clear 400 messages.
function uploadCsvFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: `The file is too large (maximum ${MAX_UPLOAD_MB} MB)`,
        LIMIT_FILE_COUNT: 'Upload only one file',
        LIMIT_UNEXPECTED_FILE: 'Send the CSV file in a form field named "file"',
      };
      return next(httpError(400, messages[err.code] || `Upload failed: ${err.message}`));
    }
    next(err);
  });
}

// POST /api/admin/comics/import   multipart/form-data, field "file"
// -> { added, updated, skipped, skipped_rows: [{ row, reason }] }
router.post('/import', uploadCsvFile, asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'No file uploaded. Send the CSV in a form field named "file"');
  if (req.file.size === 0) throw httpError(400, 'The uploaded file is empty');
  // A text CSV never contains NUL bytes; an image or spreadsheet renamed to .csv does.
  if (req.file.buffer.includes(0)) throw httpError(400, 'The file is not a text CSV file');

  try {
    const summary = await importCsv(req.file.buffer, { staffId: req.user.id });
    res.json(summary);
  } catch (err) {
    if (err.code === FOREIGN_KEY_VIOLATION) throw httpError(401, 'Admin account not found, please log in again');
    throw err;
  }
}));

module.exports = router;
