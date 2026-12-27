const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');

const router = express.Router();
router.use(requireAuth, requireAdmin);

// সব ইউজারের তালিকা, প্রতিটার সারসংক্ষেপ সহ
router.get('/users', async (req, res) => {
  const result = await pool.query(`
    SELECT
      u.id, u.name, u.email, u.is_admin, u.created_at,
      COALESCE(a.acct_count, 0)::int AS account_count,
      COALESCE(t.tx_count, 0)::int AS tx_count,
      COALESCE(t.total_income, 0) AS total_income,
      COALESCE(t.total_expense, 0) AS total_expense
    FROM users u
    LEFT JOIN (
      SELECT user_id, COUNT(*) AS acct_count FROM accounts GROUP BY user_id
    ) a ON a.user_id = u.id
    LEFT JOIN (
      SELECT user_id,
        COUNT(*) AS tx_count,
        SUM(amount) FILTER (WHERE type = 'income') AS total_income,
        SUM(amount) FILTER (WHERE type = 'expense') AS total_expense
      FROM transactions GROUP BY user_id
    ) t ON t.user_id = u.id
    ORDER BY u.created_at DESC
  `);
  res.json(result.rows);
});

// নির্দিষ্ট একজন ইউজারের বিস্তারিত — অ্যাকাউন্ট, সাম্প্রতিক লেনদেন, বাজেট
router.get('/users/:id', async (req, res) => {
  const userId = req.params.id;
  const userQ = await pool.query('SELECT id, name, email, is_admin, created_at FROM users WHERE id = $1', [userId]);
  if (!userQ.rows.length) return res.status(404).json({ error: 'ইউজার খুঁজে পাওয়া যায়নি।' });

  const accountsQ = await pool.query('SELECT id, name, color FROM accounts WHERE user_id = $1 ORDER BY id', [userId]);
  const txQ = await pool.query(
    `SELECT id, account_id, type, amount, category, note, tx_date AS date
     FROM transactions WHERE user_id = $1 ORDER BY tx_date DESC, id DESC LIMIT 100`,
    [userId]
  );
  const budgetsQ = await pool.query('SELECT category, monthly_cap FROM budgets WHERE user_id = $1', [userId]);

  res.json({
    user: userQ.rows[0],
    accounts: accountsQ.rows,
    recent_transactions: txQ.rows,
    budgets: budgetsQ.rows
  });
});

// ইউজার মুছে ফেলা (তার সব অ্যাকাউন্ট/লেনদেন/বাজেটও ক্যাসকেডে মুছে যাবে) — অপরিবর্তনীয়
router.delete('/users/:id', async (req, res) => {
  if (String(req.params.id) === String(req.userId)) {
    return res.status(400).json({ error: 'নিজের অ্যাডমিন অ্যাকাউন্ট এখান থেকে মুছতে পারবেন না।' });
  }
  const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'ইউজার খুঁজে পাওয়া যায়নি।' });
  res.json({ deleted: true });
});

// কাউকে অ্যাডমিন বানানো/বাতিল করা
router.put('/users/:id/admin', async (req, res) => {
  const { is_admin } = req.body || {};
  const result = await pool.query(
    'UPDATE users SET is_admin = $1 WHERE id = $2 RETURNING id, is_admin',
    [!!is_admin, req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'ইউজার খুঁজে পাওয়া যায়নি।' });
  res.json(result.rows[0]);
});

// সার্বিক পরিসংখ্যান
router.get('/stats', async (req, res) => {
  const usersQ = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  const txQ = await pool.query('SELECT COUNT(*)::int AS count FROM transactions');
  const acctQ = await pool.query('SELECT COUNT(*)::int AS count FROM accounts');
  res.json({
    users: usersQ.rows[0].count,
    transactions: txQ.rows[0].count,
    accounts: acctQ.rows[0].count
  });
});

module.exports = router;
