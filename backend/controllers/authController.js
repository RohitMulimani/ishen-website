const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const { issue, clear } = require('../middleware/auth');
const v = require('../utils/validate');

const DUMMY = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO5dKVO0.ZpYIJ0u4aJ0RZJ3bQXJYk1yW';

exports.register = asyncHandler(async (req, res) => {
  const name = v.str(req.body.name, 'Name', { min: 2, max: 100 });
  const email = v.email(req.body.email);
  const mobile = v.mobile(req.body.mobile);
  const password = v.password(req.body.password);
  const [ex] = await pool.query('SELECT id FROM customers WHERE email = ?', [email]);
  if (ex.length) throw new HttpError(409, 'An account with this email already exists');
  const hash = await bcrypt.hash(password, 12);
  const [r] = await pool.query('INSERT INTO customers (name, email, mobile, password_hash) VALUES (?,?,?,?)', [name, email, mobile, hash]);
  issue(res, 'customer', r.insertId);
  res.status(201).json({ success: true, user: { id: r.insertId, name, email, mobile } });
});

exports.login = asyncHandler(async (req, res) => {
  const email = v.email(req.body.email);
  const [[u]] = await pool.query('SELECT * FROM customers WHERE email = ?', [email]);
  const ok = await bcrypt.compare(String(req.body.password || ''), u ? u.password_hash : DUMMY);
  if (!u || !ok || !u.is_active) throw new HttpError(401, 'Incorrect email or password');
  issue(res, 'customer', u.id);
  res.json({ success: true, user: { id: u.id, name: u.name, email: u.email, mobile: u.mobile } });
});

exports.logout = (req, res) => { clear(res, 'customer'); res.json({ success: true }); };
exports.me = (req, res) => res.json({ success: true, user: req.customer || null });
