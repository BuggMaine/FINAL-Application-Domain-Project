// POST /api/standing-orders/cancel: cancel standing orders (recurring "every next issue" orders).
// Stateless: standing orders were never stored, so cancelling = emailing the shop (which removes the
// series from the customer's pull list) and a copy to the customer. Nothing is written anywhere.
//
// The browser sends { email, name?, series: [{ seriesKey, seriesTitle }] } (1 to 20 entries), taken
// from the copy kept in the customer's own browser. The series cannot be checked against the CSV
// (last month's SKUs are gone), so the text is length-limited, kept on one line and escaped in the
// emails; the shop reads the request before acting on it.
const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { isNonEmptyString, normalizeEmail, isValidEmail, httpError } = require('../utils/validation');
const { rateLimit } = require('../utils/rateLimit');
const { makeReference } = require('../utils/reference');
const { sendCancelStoreEmail, sendCancelCustomerEmail, errorCode } = require('../services/emailService');

const router = express.Router();

const MAX_SERIES = 20;
const MAX_TEXT = 120;

// Counted only for valid requests (just before the emails), like orders.
const cancelLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many requests from this connection. Please wait a few minutes and try again.',
});

// One line, trimmed, at most MAX_TEXT characters. Throws a 400 naming the field otherwise.
function cleanText(value, label) {
  if (!isNonEmptyString(value)) throw httpError(400, `Every standing order needs a ${label}`);
  const text = value.replace(/[\r\n\t]+/g, ' ').trim();
  if (text.length > MAX_TEXT) throw httpError(400, `A ${label} can be at most ${MAX_TEXT} characters`);
  return text;
}

// Same normalization as seriesKey in services/series.js: upper case, whitespace collapsed.
const normalizeKey = (key) => key.toUpperCase().replace(/\s+/g, ' ');

router.post(
  '/cancel',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    const email = normalizeEmail(body.email);
    if (!isValidEmail(email) || email.length > 150) throw httpError(400, 'Enter a valid email address, like name@example.com');

    let name = '';
    if (body.name !== undefined && body.name !== null && body.name !== '') {
      if (typeof body.name !== 'string') throw httpError(400, 'Name must be text');
      name = body.name.replace(/[\r\n\t]+/g, ' ').trim();
      if (name.length > 100) throw httpError(400, 'Name must be at most 100 characters');
    }

    if (!Array.isArray(body.series) || body.series.length === 0) throw httpError(400, 'Choose at least one standing order to cancel');
    if (body.series.length > MAX_SERIES) throw httpError(400, `You can cancel at most ${MAX_SERIES} standing orders at once`);

    // Merge duplicates by series key (the first title wins).
    const bySeries = new Map();
    for (const entry of body.series) {
      if (!entry || typeof entry !== 'object') throw httpError(400, 'Every standing order needs a series key');
      const seriesKey = normalizeKey(cleanText(entry.seriesKey, 'series key'));
      const seriesTitle = cleanText(entry.seriesTitle, 'series title');
      if (!bySeries.has(seriesKey)) bySeries.set(seriesKey, { seriesKey, seriesTitle });
    }
    const series = [...bySeries.values()];

    cancelLimit.hit(req.ip); // the request is valid: from here on emails are sent

    const placedAt = new Date();
    const cancellation = { reference: makeReference(placedAt, 'DN-C'), placedAt, series };
    const customer = { name, email };

    // 1. The shop. If this fails nothing was cancelled, so tell the customer to retry.
    try {
      await sendCancelStoreEmail(customer, cancellation);
    } catch (err) {
      console.error(`Cancel ${cancellation.reference}: could not email the shop: ${errorCode(err)}`);
      throw httpError(502, 'We could not send your cancellation to the shop. Nothing was cancelled. Please try again in a few minutes.');
    }

    // 2. The customer's copy. The shop already has the request, so a failure here is not fatal.
    let receiptSent = true;
    try {
      await sendCancelCustomerEmail(customer, cancellation);
    } catch (err) {
      receiptSent = false;
      console.error(`Cancel ${cancellation.reference}: shop was emailed, customer copy failed: ${errorCode(err)}`);
    }

    // No customer details are logged: only the reference and the count.
    console.log(`Cancel ${cancellation.reference}: ${series.length} standing order(s), receipt ${receiptSent ? 'sent' : 'NOT sent'}`);
    res.status(201).json({
      reference: cancellation.reference,
      receipt_sent: receiptSent,
      cancelled: series.map((s) => ({ series_key: s.seriesKey, series_title: s.seriesTitle })),
    });
  })
);

module.exports = router;
