const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const result = await pool.query(
    'SELECT category, monthly_cap FROM budgets WHERE user_id = $1',
    [req.userId]
  );
  const map = {};
  result.rows.forEach(r => { map[r.category] = Number(r.monthly_cap); });
  res.json(map);
});

// body: { "খাবার": 6000, "যাতায়াত": 3000, ... } — একসাথে সব সীমা বসিয়ে দেয়
router.put('/', async (req, res) => {
  const entries = Object.entries(req.body || {});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [category, cap] of entries) {
      const v = Number(cap);
      if (!category || Number.isNaN(v) || v < 0) continue;
      await client.query(
        `INSERT INTO budgets (user_id, category, monthly_cap) VALUES ($1,$2,$3)
         ON CONFLICT (user_id, category) DO UPDATE SET monthly_cap = EXCLUDED.monthly_cap`,
        [req.userId, category, v]
      );
    }
    await client.query('COMMIT');
    res.json({ saved: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Budget save error:', err.message);
    res.status(500).json({ error: 'বাজেট সংরক্ষণ করতে সমস্যা হয়েছে।' });
  } finally {
    client.release();
  }
});

module.exports = router;
