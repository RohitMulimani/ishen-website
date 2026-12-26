const { pool, withTransaction } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const pricing = require('../services/pricing');
const os = require('../services/orderService');
const v = require('../utils/validate');

exports.create = asyncHandler(async (req, res) => {
  const b = req.body; const a = b.address || {};
  const address = {
    name: v.str(a.name, 'Name', { min: 2, max: 100 }), mobile: v.mobile(a.mobile), email: v.email(a.email),
    line: v.str(a.line, 'Address', { min: 6, max: 300 }), city: v.str(a.city, 'City', { max: 100 }),
    state: v.oneOf(a.state, pricing.INDIAN_STATES, 'state'), pincode: v.pincode(a.pincode),
  };
  const rz = await os.razorpayClient();
  if (!rz) throw new HttpError(503, 'Online payments are not available right now. Please try again later.');

  const created = await withTransaction(async (conn) => {
    // One in-progress payment at a time per customer (stale ones are released by the cleanup job).
    const [[pending]] = await conn.query("SELECT id FROM orders WHERE customer_id = ? AND status = 'Payment Pending' AND created_at > (NOW() - INTERVAL 20 MINUTE) LIMIT 1 FOR UPDATE", [req.customer.id]);
    if (pending) throw new HttpError(409, 'You already have a payment in progress. Complete it or wait a few minutes before trying again.');
    const q = await pricing.buildQuote(conn, {
  items: b.items,
  couponCode: b.couponCode,
  state: address.state,
  customerId: req.customer.id,
  forUpdate: true,
  strict: true
});
    const number = os.orderNumber();
    const [o] = await conn.query(
      `INSERT INTO orders (order_number, customer_id, status, customer_name, customer_email, customer_mobile, ship_address, ship_city, ship_state, ship_pincode,
        subtotal, coupon_id, coupon_code, discount_amount, delivery_charge, total_amount) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [number, req.customer.id, 'Payment Pending', address.name, address.email, address.mobile, address.line, address.city, address.state, address.pincode,
        q.subtotal, q.coupon ? q.coupon.id : null, q.couponCode, q.discount, q.delivery, q.total]);
    for (const l of q.lines) {
      await conn.query('INSERT INTO order_items (order_id, product_id, product_name, product_image, mrp, unit_price, quantity, line_total) VALUES (?,?,?,?,?,?,?,?)',
        [o.insertId, l.productId, l.name, l.image, l.mrp, l.price, l.quantity, l.lineTotal]);
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?', [l.quantity, l.productId, l.quantity]);
    }
    await os.addHistory(conn, o.insertId, 'Payment Pending', 'Order placed, awaiting payment');
    if (b.saveAddress) {
      const [[ex]] = await conn.query('SELECT COUNT(*) n FROM customer_addresses WHERE customer_id = ?', [req.customer.id]);
      if (ex.n < 10) await conn.query('INSERT INTO customer_addresses (customer_id, label, full_name, mobile, address_line, city, state, pincode, is_default) VALUES (?,?,?,?,?,?,?,?,?)',
        [req.customer.id, 'Home', address.name, address.mobile, address.line, address.city, address.state, address.pincode, ex.n === 0 ? 1 : 0]);
    }
    return { id: o.insertId, number, total: q.total };
  });

  try {
    const rzOrder = await rz.client.orders.create({ amount: Math.round(created.total * 100), currency: 'INR', receipt: created.number, notes: { order_id: String(created.id) } });
    await pool.query('INSERT INTO payments (order_id, razorpay_order_id, amount, currency, status) VALUES (?,?,?,?,?)', [created.id, rzOrder.id, created.total, 'INR', 'created']);
    res.status(201).json({
      success: true, orderId: created.id, orderNumber: created.number, razorpayOrderId: rzOrder.id, amount: Math.round(created.total * 100),
      keyId: rz.keyId, prefill: { name: address.name, email: address.email, contact: address.mobile },
    });
  } catch (e) {
    console.error('Razorpay order creation failed:', e.error || e.message);
    await withTransaction((conn) => os.cancelUnpaid(conn, created.id, 'failed', 'Could not start payment'));
    throw new HttpError(502, 'Could not start the payment. Please try again.');
  }
});

exports.list = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT o.id, o.order_number, o.status, o.total_amount, o.created_at,
      (SELECT COALESCE(SUM(quantity),0) FROM order_items WHERE order_id = o.id) AS item_count,
      (SELECT product_image FROM order_items WHERE order_id = o.id LIMIT 1) AS image
     FROM orders o WHERE o.customer_id = ? AND (o.status <> 'Payment Pending' OR o.created_at > (NOW() - INTERVAL 1 DAY)) ORDER BY o.created_at DESC`, [req.customer.id]);
  res.json({ success: true, orders: rows });
});

exports.detail = asyncHandler(async (req, res) => {
  const [[o]] = await pool.query('SELECT * FROM orders WHERE id = ? AND customer_id = ?', [Number(req.params.id) || 0, req.customer.id]); // ownership check
  if (!o) throw new HttpError(404, 'Order not found');
  const paid = os.PAID_STATUSES.includes(o.status);
  const [items] = await pool.query(
    `SELECT oi.id, oi.product_id, oi.product_name, oi.product_image, oi.unit_price, oi.mrp, oi.quantity, oi.line_total, p.slug,
      (SELECT id FROM product_reviews WHERE order_item_id = oi.id) AS review_id
     FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?`, [o.id]);
  const [history] = await pool.query('SELECT status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY id', [o.id]);
  const [[pay]] = await pool.query('SELECT status, razorpay_payment_id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [o.id]);
  res.json({ success: true, order: o, items: items.map((i) => ({ ...i, can_review: paid && !i.review_id })), history, payment: pay || null });
});
