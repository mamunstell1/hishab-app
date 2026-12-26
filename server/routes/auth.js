const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: 'অনেকবার চেষ্টা করেছেন। ১৫ মিনিট পর আবার চেষ্টা করুন।' }
});

const sign = (userId) => jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '30d' });

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !name.trim() || !email || !email.trim() || !password || password.length < 6) {
      return res.status(400).json({ error: 'নাম, ইমেইল আর অন্তত ৬ অক্ষরের পাসওয়ার্ড দিন।' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3)
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
      [name.trim(), email.trim().toLowerCase(), hash]
    );
    const user = result.rows[0];
    if (!user) return res.status(409).json({ error: 'এই ইমেইলে আগেই অ্যাকাউন্ট আছে।' });
    res.status(201).json({ token: sign(user.id), user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const result = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [String(email || '').trim().toLowerCase()]
    );
    const row = result.rows[0];
    if (!row || !(await bcrypt.compare(String(password || ''), row.password_hash))) {
      // 400, not 401: the frontend treats 401 as an expired session
      return res.status(400).json({ error: 'ইমেইল বা পাসওয়ার্ড ভুল।' });
    }
    res.json({ token: sign(row.id), user: { id: row.id, name: row.name, email: row.email } });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [req.userId]);
    if (!result.rows[0]) return res.status(401).json({ error: 'আবার লগইন করুন।' });
    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
