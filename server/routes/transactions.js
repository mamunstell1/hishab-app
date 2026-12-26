const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function isValidDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

async function ownsAccount(userId, accountId) {
  const r = await pool.query('SELECT id FROM accounts WHERE id = $1 AND user_id = $2', [accountId, userId]);
  return r.rows.length > 0;
}

// লেনদেনের তালিকা — ঐচ্ছিকভাবে account_id ও মাস (YYYY-MM) দিয়ে ফিল্টার করা যায়
router.get('/', async (req, res) => {
  const { account_id, month } = req.query;
  const params = [req.userId];
  let where = 'user_id = $1';
  if (account_id) {
    params.push(account_id);
    where += ` AND account_id = $${params.length}`;
  }
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    params.push(month + '-01');
    where += ` AND date_trunc('month', tx_date) = $${params.length}::date`;
  }
  const result = await pool.query(
    `SELECT id, account_id, type, amount, category, note, tx_date AS date
     FROM transactions WHERE ${where} ORDER BY tx_date DESC, id DESC LIMIT 1000`,
    params
  );
  res.json(result.rows);
});

// সাধারণ আয়/ব্যয় বা পরিচিতকে "টাকা পাঠানো" (ম্যানুয়াল, ইন্টারনাল লেজার — কোনো ব্যাংক এপিআই ছোঁয় না)
router.post('/', async (req, res) => {
  const { account_id, type, amount, category, note, date } = req.body || {};
  const amt = Number(amount);
  if (!account_id || !(await ownsAccount(req.userId, account_id))) {
    return res.status(400).json({ error: 'সঠিক অ্যাকাউন্ট বেছে নিন।' });
  }
  if (type !== 'income' && type !== 'expense') {
    return res.status(400).json({ error: 'লেনদেনের ধরন ভুল।' });
  }
  if (!amt || amt <= 0) {
    return res.status(400).json({ error: 'সঠিক পরিমাণ লিখুন।' });
  }
  if (!category || !category.trim()) {
    return res.status(400).json({ error: 'খাত বেছে নিন।' });
  }
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'তারিখ সঠিক ফরম্যাটে দিন (YYYY-MM-DD)।' });
  }
  const result = await pool.query(
    `INSERT INTO transactions (user_id, account_id, type, amount, category, note, tx_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, account_id, type, amount, category, note, tx_date AS date`,
    [req.userId, account_id, type, amt, category.trim(), (note || '').trim().slice(0, 200), date]
  );
  res.status(201).json(result.rows[0]);
});

// নিজের এক অ্যাকাউন্ট থেকে আরেক অ্যাকাউন্টে স্থানান্তর — দুটো সংযুক্ত সারি তৈরি হয়
router.post('/transfer', async (req, res) => {
  const { from_account_id, to_account_id, amount, note, date } = req.body || {};
  const amt = Number(amount);
  if (!from_account_id || !to_account_id || from_account_id === to_account_id) {
    return res.status(400).json({ error: 'ভিন্ন দুটি অ্যাকাউন্ট বেছে নিন।' });
  }
  if (!(await ownsAccount(req.userId, from_account_id)) || !(await ownsAccount(req.userId, to_account_id))) {
    return res.status(400).json({ error: 'অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।' });
  }
  if (!amt || amt <= 0) {
    return res.status(400).json({ error: 'সঠিক পরিমাণ লিখুন।' });
  }
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'তারিখ সঠিক ফরম্যাটে দিন (YYYY-MM-DD)।' });
  }
  const group = crypto.randomUUID();
  const cleanNote = (note || 'নিজের অ্যাকাউন্টে স্থানান্তর').trim().slice(0, 200);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await client.query(
      `INSERT INTO transactions (user_id, account_id, type, amount, category, note, tx_date, transfer_group)
       VALUES ($1,$2,'expense',$3,'নিজের মধ্যে ট্রান্সফার',$4,$5,$6)
       RETURNING id, account_id, type, amount, category, note, tx_date AS date`,
      [req.userId, from_account_id, amt, cleanNote, date, group]
    );
    const inn = await client.query(
      `INSERT INTO transactions (user_id, account_id, type, amount, category, note, tx_date, transfer_group)
       VALUES ($1,$2,'income',$3,'নিজের মধ্যে ট্রান্সফার',$4,$5,$6)
       RETURNING id, account_id, type, amount, category, note, tx_date AS date`,
      [req.userId, to_account_id, amt, cleanNote, date, group]
    );
    await client.query('COMMIT');
    res.status(201).json([out.rows[0], inn.rows[0]]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Transfer error:', err.message);
    res.status(500).json({ error: 'স্থানান্তর করতে সমস্যা হয়েছে।' });
  } finally {
    client.release();
  }
});

router.delete('/:id', async (req, res) => {
  const result = await pool.query(
    'DELETE FROM transactions WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.userId]
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'লেনদেন খুঁজে পাওয়া যায়নি।' });
  }
  res.json({ deleted: true });
});

module.exports = router;
