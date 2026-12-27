// একজন ইউজারকে অ্যাডমিন বানানোর জন্য — টার্মিনাল থেকে চালাতে হয়, ওয়েব থেকে না (নিরাপত্তার জন্য)
// ব্যবহার: node server/make-admin.js email@example.com
require('dotenv').config();
const pool = require('./db');

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error('ব্যবহার: node server/make-admin.js email@example.com');
    process.exit(1);
  }
  const result = await pool.query(
    'UPDATE users SET is_admin = true WHERE email = $1 RETURNING id, name, email',
    [email.toLowerCase()]
  );
  if (!result.rows.length) {
    console.error('এই ইমেইলে কোনো ইউজার খুঁজে পাওয়া যায়নি:', email);
  } else {
    console.log(result.rows[0].name, '(', result.rows[0].email, ') এখন অ্যাডমিন।');
  }
  await pool.end();
}

main();
