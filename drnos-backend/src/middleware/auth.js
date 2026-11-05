// Authentication middleware.
//   authenticate      - requires a valid JWT in "Authorization: Bearer <token>"
//   requireRole(role) - requires the logged-in user to have that role ('admin' or 'customer')
//
// Usage: router.get('/x', authenticate, requireRole('admin'), handler)
const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'You must be logged in' });
  }

  try {
    // Only accept tokens signed the way we sign them (HS256 with our secret).
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch (err) {
    // Expired, tampered with, or signed with a different secret
    return res.status(401).json({ error: 'Invalid or expired token, please log in again' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: 'You do not have permission to do this' });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
