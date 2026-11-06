// A tiny in-memory limiter. The order route sends email to an address the visitor types,
// so without a limit anyone could use it to flood someone's inbox.
// It keeps only a counter per IP address, in memory, and forgets it after the window.
const { httpError } = require('./validation');

function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, resetAt }

  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const entry = hits.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      hits.set(req.ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return next(httpError(429, 'Too many orders from this connection. Please wait a few minutes and try again.'));
    }
    next();
  };
}

module.exports = { rateLimit };
