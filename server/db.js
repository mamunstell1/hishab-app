const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL সেট করা নেই। .env.example কপি করে .env বানান এবং মান বসান।');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on('error', (err) => {
  console.error('ডেটাবেস পুল-এ অপ্রত্যাশিত সমস্যা:', err.message);
});

module.exports = pool;
