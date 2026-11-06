// Small helpers for validating request input by hand.

// True when value is a string with at least one non-space character.
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Trimmed and lowercase.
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
// with the given HTTP status (e.g. 400, 429, 502).
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = { isNonEmptyString, normalizeEmail, isValidEmail, httpError };
