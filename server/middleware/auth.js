const jwt = require('jsonwebtoken');

// Authorization: Bearer <token> হেডার থেকে ইউজার যাচাই করে।
// সফল হলে req.userId বসিয়ে দেয়।
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'লগইন করা নেই। অনুগ্রহ করে আবার লগইন করুন।' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়ে গেছে। আবার লগইন করুন।' });
  }
}

module.exports = { requireAuth };
