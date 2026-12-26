const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const PALETTE = ['#2E7D5B', '#4F7CAC', '#7A5C9E', '#C9598A', '#D9902A', '#2F8F8F'];

router.get('/', async (req, res) => {
  const result = await pool.query(
    'SELECT id, name, color FROM accounts WHERE user_id = $1 ORDER BY id',
    [req.userId]
  );
  res.json(result.rows);
});

router.post('/', async (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'অ্যাকাউন্টের নাম লিখুন।' });
  }
  const countResult = await pool.query('SELECT COUNT(*) FROM accounts WHERE user_id = $1', [req.userId]);
  const color = PALETTE[Number(countResult.rows[0].count) % PALETTE.length];
  const result = await pool.query(
    'INSERT INTO accounts (user_id, name, color) VALUES ($1, $2, $3) RETURNING id, name, color',
    [req.userId, name.trim(), color]
  );
  res.status(201).json(result.rows[0]);
});

router.delete('/:id', async (req, res) => {
  const result = await pool.query(
    'DELETE FROM accounts WHERE id = $1 AND user_id = $2 RETURNING id',
    [req.params.id, req.userId]
  );
  if (!result.rows.length) {
    return res.status(404).json({ error: 'অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।' });
  }
  res.json({ deleted: true });
});

module.exports = router;
