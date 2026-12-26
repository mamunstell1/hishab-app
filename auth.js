const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// বারবার ভুল লগইন চেষ্টা ঠেকাতে সীমা
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' }
});

function validEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'নাম লিখুন।' });
  }
  if (!validEmail(email)) {
    return res.status(400).json({ error: 'সঠিক ইমেইল ঠিকানা লিখুন।' });
  }
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।' });
  }

  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length) {
      return res.status(409).json({ error: 'এই ইমেইলে আগে থেকেই একটি অ্যাকাউন্ট আছে।' });
    }

    const hash = await bcrypt.hash(password, 12);
    await client.query('BEGIN');
    const userResult = await client.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name.trim(), email.toLowerCase(), hash]
    );
    const user = userResult.rows[0];

    // শুরুতে ব্যবহারের সুবিধার জন্য একটা ডিফল্ট অ্যাকাউন্ট তৈরি
    await client.query(
      'INSERT INTO accounts (user_id, name, color) VALUES ($1, $2, $3)',
      [user.id, 'নগদ', '#2E7D5B']
    );
    await client.query('COMMIT');

    const token = signToken(user.id);
    res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, is_admin: false } });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Register error:', err.message);
    res.status(500).json({ error: 'অ্যাকাউন্ট তৈরি করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।' });
  } finally {
    client.release();
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!validEmail(email) || !password) {
    return res.status(400).json({ error: 'ইমেইল ও পাসওয়ার্ড দিন।' });
  }
  try {
    const result = await pool.query(
      'SELECT id, name, email, password_hash, is_admin FROM users WHERE email = $1',
      [email.toLowerCase()]
    );
    const user = result.rows[0];
    // ইমেইল না থাকলেও একই রকম বার্তা দেওয়া হয়, যাতে কোন ইমেইল নিবন্ধিত তা বোঝা না যায়
    const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!ok) {
      return res.status(401).json({ error: 'ইমেইল বা পাসওয়ার্ড ভুল।' });
    }
    const token = signToken(user.id);
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, is_admin: user.is_admin } });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: 'লগইন করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।' });
  }
});

// টোকেন বৈধ থাকলে ব্যবহারকারীর তথ্য ফেরত দেয় — পেজ রিফ্রেশে সেশন ফিরিয়ে আনতে ব্যবহৃত
router.get('/me', requireAuth, async (req, res) => {
  const result = await pool.query('SELECT id, name, email, is_admin FROM users WHERE id = $1', [req.userId]);
  if (!result.rows.length) return res.status(401).json({ error: 'ব্যবহারকারী পাওয়া যায়নি।' });
  res.json({ user: result.rows[0] });
});

module.exports = router;
