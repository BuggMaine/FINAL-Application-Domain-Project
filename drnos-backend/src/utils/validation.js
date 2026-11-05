// Small helpers for validating request input by hand.

// True when value is a string with at least one non-space character.
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Emails are stored trimmed and lowercase.
function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

// A simple "looks like an email" check: something@something.something.
// Spaces and the characters , ; < > " ' ( ) are not allowed: mail software reads them as
// separators, so "a,b@x.com" would send the order email to a second address.
function isValidEmail(email) {
  return /^[^\s@,;<>"'()]+@[^\s@,;<>"'()]+\.[^\s@,;<>"'()]+$/.test(email);
}

// Creates an error that the central error handler turns into { error: message }
// with the given HTTP status (e.g. 400, 404, 409).
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Parses a positive whole number from text (e.g. a route :id or ?page=).
// Returns null if it is not one. Max is PostgreSQL's INT limit.
function parsePositiveInt(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const number = Number(text);
  return number >= 1 && number <= 2147483647 ? number : null;
}

module.exports = { isNonEmptyString, normalizeEmail, isValidEmail, httpError, parsePositiveInt };
