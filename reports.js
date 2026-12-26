const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/monthly', async (req, res) => {
  const { month, account_id } = req.query; // month: YYYY-MM
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: 'month প্যারামিটার YYYY-MM ফরম্যাটে দিন।' });
  }
  const acctFilter = account_id ? 'AND account_id = $3' : '';
  const params = account_id ? [req.userId, month + '-01', account_id] : [req.userId, month + '-01'];

  const totalsQ = await pool.query(
    `SELECT type, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE user_id = $1 AND date_trunc('month', tx_date) = $2::date ${acctFilter}
     GROUP BY type`,
    params
  );
  let income = 0, expense = 0;
  totalsQ.rows.forEach(r => { if (r.type === 'income') income = Number(r.total); else expense = Number(r.total); });

  const catQ = await pool.query(
    `SELECT category, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE user_id = $1 AND type = 'expense' AND date_trunc('month', tx_date) = $2::date ${acctFilter}
     GROUP BY category ORDER BY total DESC`,
    params
  );

  // গত ৬ মাসের প্রবণতা (নির্বাচিত মাস পর্যন্ত)
  const trendParams = account_id
    ? [req.userId, month + '-01', account_id]
    : [req.userId, month + '-01'];
  const trendAcctFilter = account_id ? 'AND account_id = $3' : '';
  const trendQ = await pool.query(
    `SELECT to_char(date_trunc('month', tx_date), 'YYYY-MM') AS ym, type, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE user_id = $1
       AND tx_date >= date_trunc('month', $2::date) - interval '5 months'
       AND tx_date < date_trunc('month', $2::date) + interval '1 month'
       ${trendAcctFilter}
     GROUP BY ym, type ORDER BY ym`,
    trendParams
  );
  const trendMap = {};
  trendQ.rows.forEach(r => {
    trendMap[r.ym] = trendMap[r.ym] || { income: 0, expense: 0 };
    trendMap[r.ym][r.type] = Number(r.total);
  });

  res.json({
    month,
    income,
    expense,
    net: income - expense,
    categories: catQ.rows.map(r => ({ category: r.category, total: Number(r.total) })),
    trend: trendMap
  });
});

module.exports = router;
