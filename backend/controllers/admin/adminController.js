const bcrypt = require('bcryptjs');
const { pool } = require('../../config/db');
const { HttpError, asyncHandler } = require('../../middleware/errorHandler');
const { issue, clear } = require('../../middleware/auth');
const settingsSvc = require('../../services/settings');
const { SALE } = require('../../services/orderService');
const v = require('../../utils/validate');

const DUMMY = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO5dKVO0.ZpYIJ0u4aJ0RZJ3bQXJYk1yW';

exports.login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [[a]] = await pool.query('SELECT * FROM admin_users WHERE email = ?', [email]);
  const ok = await bcrypt.compare(String(req.body.password || ''), a ? a.password_hash : DUMMY);
  if (!a || !ok) throw new HttpError(401, 'Incorrect email or password');
  await pool.query('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [a.id]);
  issue(res, 'admin', a.id);
  res.json({ success: true, admin: { id: a.id, name: a.name, email: a.email } });
});
exports.logout = (req, res) => { clear(res, 'admin'); res.json({ success: true }); };
exports.me = (req, res) => res.json({ success: true, admin: req.admin });
exports.updateProfile = asyncHandler(async (req, res) => {
  const name = v.str(req.body.name, 'Name', { min: 2, max: 100 }); const email = v.email(req.body.email);
  const [dup] = await pool.query('SELECT id FROM admin_users WHERE email = ? AND id <> ?', [email, req.admin.id]);
  if (dup.length) throw new HttpError(409, 'That email is already in use');
  if (req.body.newPassword) {
    const [[a]] = await pool.query('SELECT password_hash FROM admin_users WHERE id = ?', [req.admin.id]);
    if (!(await bcrypt.compare(String(req.body.currentPassword || ''), a.password_hash))) throw new HttpError(400, 'Current password is incorrect');
    const np = String(req.body.newPassword); if (np.length < 10) throw new HttpError(400, 'New password must be at least 10 characters');
    await pool.query('UPDATE admin_users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(np, 12), req.admin.id]);
  }
  await pool.query('UPDATE admin_users SET name = ?, email = ? WHERE id = ?', [name, email, req.admin.id]);
  res.json({ success: true });
});

exports.dashboard = asyncHandler(async (req, res) => {
  const [[t]] = await pool.query(`SELECT COALESCE(SUM(o.total_amount),0) revenue, COUNT(*) orders FROM orders o WHERE ${SALE}`);
  const [[sold]] = await pool.query(`SELECT COALESCE(SUM(oi.quantity),0) n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${SALE}`);
  const [[cust]] = await pool.query('SELECT COUNT(*) n FROM customers');
  const [recent] = await pool.query('SELECT id, order_number, customer_name, status, total_amount, created_at FROM orders ORDER BY id DESC LIMIT 8');
  const [best] = await pool.query(`SELECT oi.product_name, SUM(oi.quantity) units, SUM(oi.line_total) revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${SALE} GROUP BY oi.product_id, oi.product_name ORDER BY units DESC LIMIT 5`);
  const [monthly] = await pool.query(`SELECT DATE_FORMAT(o.created_at,'%Y-%m') AS label, COUNT(*) orders, SUM(o.total_amount) revenue FROM orders o WHERE ${SALE} AND o.created_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 11 MONTH) GROUP BY DATE_FORMAT(o.created_at,'%Y-%m') ORDER BY label`);
  const [daily] = await pool.query(`SELECT DATE(o.created_at) AS day, COUNT(*) orders, SUM(o.total_amount) revenue FROM orders o WHERE ${SALE} AND o.created_at >= (CURDATE() - INTERVAL 6 DAY) GROUP BY day ORDER BY day`);
  res.json({ success: true, totals: { revenue: Number(t.revenue), orders: t.orders, productsSold: Number(sold.n), customers: cust.n }, recent, best, monthly, daily });
});

exports.reports = asyncHandler(async (req, res) => {
  const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const to = ok(req.query.to) ? req.query.to : new Date().toISOString().slice(0, 10);
  const from = ok(req.query.from) ? req.query.from : new Date(Date.now() - 89 * 864e5).toISOString().slice(0, 10);
  const range = `${SALE} AND o.created_at >= ? AND o.created_at < (? + INTERVAL 1 DAY)`; const p = [from, to];
  const [[tot]] = await pool.query(`SELECT COALESCE(SUM(o.total_amount),0) revenue, COUNT(*) orders FROM orders o WHERE ${range}`, p);
  const [daily] = await pool.query(`SELECT DATE(o.created_at) label, COUNT(*) orders, SUM(o.total_amount) revenue FROM orders o WHERE ${range} GROUP BY label ORDER BY label DESC`, p);
  const [weekly] = await pool.query(`SELECT YEARWEEK(o.created_at,1) wk, MIN(DATE(o.created_at)) label, COUNT(*) orders, SUM(o.total_amount) revenue FROM orders o WHERE ${range} GROUP BY wk ORDER BY wk DESC`, p);
  const [monthly] = await pool.query(`SELECT DATE_FORMAT(o.created_at,'%Y-%m') label, COUNT(*) orders, SUM(o.total_amount) revenue FROM orders o WHERE ${range} GROUP BY label ORDER BY label DESC`, p);
  const [products] = await pool.query(`SELECT oi.product_name label, SUM(oi.quantity) units, SUM(oi.line_total) revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${range} GROUP BY oi.product_id, oi.product_name ORDER BY revenue DESC`, p);
  const [orders] = await pool.query(`SELECT o.id, o.order_number, o.customer_name, o.status, o.subtotal, o.discount_amount, o.delivery_charge, o.total_amount, o.created_at FROM orders o WHERE ${range} ORDER BY o.id DESC LIMIT 500`, p);
  res.json({ success: true, from, to, total: { revenue: Number(tot.revenue), orders: tot.orders }, daily, weekly, monthly, products, orders });
});

exports.customers = asyncHandler(async (req, res) => {
  const q = String(req.query.search || '').trim(); const params = []; let w = '';
  if (q) { w = 'WHERE c.name LIKE ? OR c.email LIKE ? OR c.mobile LIKE ?'; params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const [rows] = await pool.query(
    `SELECT c.id, c.name, c.email, c.mobile, c.created_at,
      (SELECT CONCAT(a.address_line, ', ', a.city, ', ', a.state, ' ', a.pincode) FROM customer_addresses a WHERE a.customer_id = c.id ORDER BY a.is_default DESC, a.id LIMIT 1) AS address,
      (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND ${SALE}) AS total_orders,
      (SELECT COALESCE(SUM(o.total_amount),0) FROM orders o WHERE o.customer_id = c.id AND ${SALE}) AS total_spent
     FROM customers c ${w} ORDER BY c.id DESC LIMIT 500`, params);
  res.json({ success: true, customers: rows });
});
exports.customerDetail = asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const [[c]] = await pool.query('SELECT id, name, email, mobile, created_at FROM customers WHERE id = ?', [id]);
  if (!c) throw new HttpError(404, 'Customer not found');
  const [addresses] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ?', [id]);
  const [orders] = await pool.query('SELECT id, order_number, status, total_amount, created_at FROM orders WHERE customer_id = ? ORDER BY id DESC', [id]);
  res.json({ success: true, customer: c, addresses, orders });
});

exports.reviews = asyncHandler(async (req, res) => {
  const st = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null;
  const [rows] = await pool.query(
    `SELECT r.id, r.rating, r.comment, r.status, r.created_at, c.name AS customer_name, p.name AS product_name FROM product_reviews r
     JOIN customers c ON c.id = r.customer_id JOIN products p ON p.id = r.product_id ${st ? 'WHERE r.status = ?' : ''} ORDER BY r.id DESC LIMIT 300`, st ? [st] : []);
  res.json({ success: true, reviews: rows });
});
exports.reviewStatus = asyncHandler(async (req, res) => {
  await pool.query('UPDATE product_reviews SET status = ? WHERE id = ?', [v.oneOf(req.body.status, ['approved', 'rejected', 'pending'], 'status'), Number(req.params.id) || 0]);
  res.json({ success: true });
});
exports.reviewDelete = asyncHandler(async (req, res) => { await pool.query('DELETE FROM product_reviews WHERE id = ?', [Number(req.params.id) || 0]); res.json({ success: true }); });

const couponFields = (b) => {
  const type = v.oneOf(b.discount_type, ['percent', 'fixed'], 'discount type');
  const value = v.money(b.discount_value, 'Discount value', { min: 1 });
  if (type === 'percent' && value > 100) throw new HttpError(400, 'Percentage cannot exceed 100');
  let exp = null;
  if (b.expires_at) { const d = new Date(b.expires_at); if (isNaN(d)) throw new HttpError(400, 'Invalid expiry date'); exp = d.toISOString().slice(0, 19).replace('T', ' '); }
  return {
    code: v.str(b.code, 'Code', { min: 3, max: 40 }).toUpperCase().replace(/[^A-Z0-9_-]/g, ''), discount_type: type, discount_value: value,
    min_order_value: v.money(b.min_order_value || 0, 'Minimum order'), max_discount: v.money(b.max_discount, 'Maximum discount', { optional: true, min: 1 }),
    expires_at: exp, usage_limit: v.int(b.usage_limit, 'Usage limit', { optional: true, min: 1 }), is_active: v.bool(b.is_active),
  };
};
exports.coupons = asyncHandler(async (req, res) => { const [rows] = await pool.query('SELECT * FROM coupons ORDER BY id DESC'); res.json({ success: true, coupons: rows }); });
exports.couponSave = asyncHandler(async (req, res) => {
  const f = couponFields(req.body); const id = Number(req.params.id) || 0;
  try {
    if (id) await pool.query('UPDATE coupons SET ? WHERE id = ?', [f, id]); else await pool.query('INSERT INTO coupons SET ?', [f]);
  } catch (e) { if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'A coupon with this code already exists'); throw e; }
  res.json({ success: true });
});
exports.couponDelete = asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const [[u]] = await pool.query('SELECT COUNT(*) n FROM orders WHERE coupon_id = ?', [id]);
  if (u.n) { await pool.query('UPDATE coupons SET is_active = 0 WHERE id = ?', [id]); return res.json({ success: true, deactivated: true }); }
  await pool.query('DELETE FROM coupons WHERE id = ?', [id]); res.json({ success: true });
});

const SETTING_KEYS = ['site_name', 'tagline', 'contact_email', 'contact_phone', 'contact_address', 'instagram_username', 'delivery_maharashtra', 'delivery_other', 'razorpay_key_id', 'razorpay_key_secret', 'razorpay_webhook_secret'];
const SECRET_KEYS = ['razorpay_key_secret', 'razorpay_webhook_secret'];
exports.getSettings = asyncHandler(async (req, res) => {
  settingsSvc.invalidate(); const s = await settingsSvc.all(); const out = {};
  SETTING_KEYS.forEach((k) => { out[k] = SECRET_KEYS.includes(k) ? (s[k] ? '••••' + String(s[k]).slice(-4) : '') : (s[k] || ''); });
  res.json({ success: true, settings: out });
});
exports.saveSettings = asyncHandler(async (req, res) => {
  const b = req.body;
  const clean = {
    site_name: v.str(b.site_name, 'Website name', { max: 60 }), tagline: v.str(b.tagline, 'Tagline', { optional: true, max: 120 }) || '',
    contact_email: v.email(b.contact_email), contact_phone: v.str(b.contact_phone, 'Phone', { optional: true, max: 30 }) || '', contact_address: v.str(b.contact_address, 'Address', { optional: true, max: 250 }) || '',
    instagram_username: v.str(b.instagram_username, 'Instagram username', { max: 40 }).replace(/^@/, ''),
    delivery_maharashtra: String(v.money(b.delivery_maharashtra, 'Maharashtra delivery charge', { max: 5000 })), delivery_other: String(v.money(b.delivery_other, 'Other states delivery charge', { max: 5000 })),
    razorpay_key_id: v.str(b.razorpay_key_id, 'Razorpay Key ID', { optional: true, max: 100 }) || '',
  };
  SECRET_KEYS.forEach((k) => { if (b[k] !== undefined && !String(b[k]).startsWith('••')) clean[k] = String(b[k]).trim().slice(0, 200); });
  for (const [k, val] of Object.entries(clean)) await pool.query('INSERT INTO website_settings (setting_key, setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [k, val]);
  settingsSvc.invalidate();
  res.json({ success: true });
});

exports.messages = asyncHandler(async (req, res) => { const [rows] = await pool.query('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200'); res.json({ success: true, messages: rows }); });
exports.messageRead = asyncHandler(async (req, res) => { await pool.query('UPDATE contact_messages SET is_read = 1 WHERE id = ?', [Number(req.params.id) || 0]); res.json({ success: true }); });
