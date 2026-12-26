const { pool, withTransaction } = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');
const pricing = require('../services/pricing');
const v = require('../utils/validate');

exports.get = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ci.product_id AS productId, ci.quantity FROM cart_items ci JOIN carts c ON c.id = ci.cart_id
     JOIN products p ON p.id = ci.product_id AND p.is_active = 1 WHERE c.customer_id = ?`, [req.customer.id]);
  res.json({ success: true, items: rows });
});

// Replaces the saved cart with the given items.
exports.replace = asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 50) : [];
  const clean = new Map();
  for (const it of items) {
    const id = v.int(it.productId, 'Product', { min: 1 }); const qty = v.int(it.quantity, 'Quantity', { min: 1, max: 99 });
    clean.set(id, qty);
  }
  await withTransaction(async (conn) => {
    await conn.query('INSERT IGNORE INTO carts (customer_id) VALUES (?)', [req.customer.id]);
    const [[cart]] = await conn.query('SELECT id FROM carts WHERE customer_id = ?', [req.customer.id]);
    await conn.query('DELETE FROM cart_items WHERE cart_id = ?', [cart.id]);
    if (clean.size) {
      const [valid] = await conn.query('SELECT id FROM products WHERE is_active = 1 AND id IN (?)', [[...clean.keys()]]);
      const rows = valid.map((p) => [cart.id, p.id, clean.get(p.id)]);
      if (rows.length) await conn.query('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES ?', [rows]);
    }
  });
  res.json({ success: true });
});

// Public: prices a cart (live prices, stock, coupon, delivery). Never trusts client prices.
exports.quote = asyncHandler(async (req, res) => {
  const state = req.body.state && pricing.INDIAN_STATES.includes(req.body.state) ? req.body.state : null;
  const q = await pricing.buildQuote(pool, {
  items: req.body.items,
  couponCode: req.body.couponCode,
  state,
  customerId: req.customer?.id
});
  res.json({ success: true, lines: q.lines, issues: q.issues, subtotal: q.subtotal, discount: q.discount, couponCode: q.couponCode, couponError: q.couponError, delivery: q.delivery, total: q.total });
});
