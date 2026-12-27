require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change-this-to-a-long-random-string') {
  console.warn('সতর্কতা: JWT_SECRET ডিফল্ট রাখা আছে। প্রোডাকশনে ব্যবহারের আগে .env-এ এটি বদলে দিন।');
}

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '200kb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/budgets', require('./routes/budgets'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/admin', require('./routes/admin'));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// ফ্রন্টএন্ড স্ট্যাটিক ফাইল পরিবেশন
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// সাধারণ এরর হ্যান্ডলার
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'সার্ভারে একটা সমস্যা হয়েছে।' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`হিসাব সার্ভার চলছে: http://localhost:${PORT}`);
});
