// A tiny in-memory limiter. The order route sends email to an address the visitor types,
// so without a limit anyone could use it to flood someone's inbox.
// It keeps only a counter per IP address, in memory, and forgets it after the window.
//
// Two ways to use it:
//   router.post('/', rateLimit({...}), handler)   as middleware (counts every request), or
//   const limit = rateLimit({...}); limit.hit(req.ip)   inside a handler, e.g. only after the
//   input is valid, so only requests that really send email are counted. hit() throws a 429.
const { httpError } = require('./validation');

const TOO_MANY = 'Too many orders from this connection. Please wait a few minutes and try again.';

function rateLimit({ windowMs, max, message = TOO_MANY }) {
  const hits = new Map(); // ip -> { count, resetAt }

  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs).unref();

  // Counts one request for this ip. Throws a 429 error when it is over the limit.
  function hit(ip) {
    const now = Date.now();
    const entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return;
    }
    entry.count += 1;
    if (entry.count > max) throw httpError(429, message);
  }

  const middleware = (req, res, next) => {
    try {
      hit(req.ip);
      next();
    } catch (err) {
      next(err);
    }
  };
  middleware.hit = hit;
  return middleware;
}

module.exports = { rateLimit };
