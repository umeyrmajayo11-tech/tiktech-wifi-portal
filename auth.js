const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET;
function signAdmin(admin) { return jwt.sign({ sub: admin.id, username: admin.username, role: 'owner' }, SECRET, { expiresIn: '12h' }); }
function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  try { const payload = jwt.verify(token, SECRET); if (payload.role !== 'owner') throw new Error('role'); req.admin = payload; next(); }
  catch { res.status(401).json({ error: 'Tafadhali ingia tena kwenye akaunti ya mmiliki.' }); }
}
module.exports = { signAdmin, requireAdmin };
