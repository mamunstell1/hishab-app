// schema.sql চালিয়ে টেবিলগুলো তৈরি করে।
// চালানোর নিয়ম: npm run migrate
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL সেট করা নেই। .env ফাইল দেখুন (.env.example থেকে কপি করুন)।');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  try {
    await pool.query(sql);
    console.log('ডেটাবেস স্কিমা সফলভাবে তৈরি/হালনাগাদ হয়েছে।');
  } catch (err) {
    console.error('স্কিমা চালাতে সমস্যা হয়েছে:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
