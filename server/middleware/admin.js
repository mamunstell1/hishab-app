const pool = require('../db');

// requireAuth এর পরে ব্যবহার করতে হবে — req.userId থেকে is_admin যাচাই করে
async function requireAdmin(req, res, next) {
  try {
    const result = await pool.query('SELECT is_admin FROM users WHERE id = $1', [req.userId]);
    if (!result.rows.length || !result.rows[0].is_admin) {
      return res.status(403).json({ error: 'এই অংশে প্রবেশের অনুমতি নেই।' });
    }
    next();
  } catch (err) {
    console.error('Admin check error:', err.message);
    res.status(500).json({ error: 'যাচাই করতে সমস্যা হয়েছে।' });
  }
}

module.exports = { requireAdmin };
