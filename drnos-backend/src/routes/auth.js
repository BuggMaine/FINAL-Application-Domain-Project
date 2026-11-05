// Register (customers only) and login (admin or customer).
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { isNonEmptyString, normalizeEmail, isValidEmail, httpError } = require('../utils/validation');

const router = express.Router();

// Hash of a random value, compared against when the email is unknown (see login).
const DUMMY_HASH = bcrypt.hashSync(require('crypto').randomBytes(16).toString('hex'), 10);

// Token payload is only { id, role }. id is staff_id for admins, cus_id for customers.
function createToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// POST /api/auth/register  - always creates a CUSTOMER, never an admin.
router.post('/register', asyncHandler(async (req, res) => {
  const { name, password } = req.body || {};
  const email = normalizeEmail(req.body && req.body.email);

  if (!isNonEmptyString(name)) throw httpError(400, 'Name is required');
  if (name.trim().length > 100) throw httpError(400, 'Name must be at most 100 characters');
  if (!isValidEmail(email)) throw httpError(400, 'A valid email is required');
  if (email.length > 150) throw httpError(400, 'Email must be at most 150 characters');
  if (typeof password !== 'string' || password.length < 6) {
    throw httpError(400, 'Password must be at least 6 characters');
  }

  // The email must not belong to the admin or to another customer.
  const existing = await pool.query(
    `SELECT 1 FROM staff WHERE email = $1
     UNION ALL
     SELECT 1 FROM customer WHERE email = $1`,
    [email]
  );
  if (existing.rows.length > 0) throw httpError(409, 'An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, 10);

  let customer;
  try {
    const { rows } = await pool.query(
      `INSERT INTO customer (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING cus_id, name, email`,
      [name.trim(), email, passwordHash]
    );
    customer = rows[0];
  } catch (err) {
    // 23505 = unique violation (two sign-ups with the same email at the same moment)
    if (err.code === '23505') throw httpError(409, 'An account with this email already exists');
    throw err;
  }

  res.status(201).json({
    token: createToken(customer.cus_id, 'customer'),
    user: { id: customer.cus_id, name: customer.name, email: customer.email, role: 'customer' },
  });
}));

// POST /api/auth/login  - checks staff (admin) first, then customers.
router.post('/login', asyncHandler(async (req, res) => {
  const { password } = req.body || {};
  const email = normalizeEmail(req.body && req.body.email);

  if (!email || typeof password !== 'string' || password === '') {
    throw httpError(400, 'Email and password are required');
  }

  let account = null;
  let role = null;

  const staff = await pool.query(
    'SELECT staff_id AS id, name, email, password_hash FROM staff WHERE email = $1',
    [email]
  );
  if (staff.rows.length > 0) {
    account = staff.rows[0];
    role = 'admin';
  } else {
    const customer = await pool.query(
      'SELECT cus_id AS id, name, email, password_hash FROM customer WHERE email = $1',
      [email]
    );
    if (customer.rows.length > 0) {
      account = customer.rows[0];
      role = 'customer';
    }
  }

  // Same message AND about the same response time for an unknown email and a wrong password,
  // so nobody can find out which emails have an account. (For an unknown email we still run
  // bcrypt against a dummy hash; skipping it would make that answer noticeably faster.)
  const passwordOk = await bcrypt.compare(password, account ? account.password_hash : DUMMY_HASH);
  if (!account || !passwordOk) throw httpError(401, 'Invalid email or password');

  res.json({
    token: createToken(account.id, role),
    user: { id: account.id, name: account.name, email: account.email, role },
  });
}));

module.exports = router;
