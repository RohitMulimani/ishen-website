// Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='StrongPass123' ADMIN_NAME='Owner' npm run create-admin
require('../config/env');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

(async () => {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = process.env.ADMIN_NAME || 'ISHEN Admin';
  if (!email || password.length < 10) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (min 10 characters) before running.');
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    'INSERT INTO admin_users (name, email, password_hash) VALUES (?,?,?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), name = VALUES(name)',
    [name, email, hash]);
  console.log(`Admin ready: ${email}`);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
