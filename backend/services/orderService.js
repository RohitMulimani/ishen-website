const { pool } = require('../config/db');
const settings = require('./settings');

const PAID_STATUSES = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered'];
// SQL fragment: orders that count as real sales
const SALE = "o.status NOT IN ('Payment Pending','Cancelled')";

function orderNumber() {
  const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
  return `ISH${Date.now().toString(36).toUpperCase()}${rand}`;
}

async function addHistory(db, orderId, status, note = null, adminId = null) {
  await db.query('INSERT INTO order_status_history (order_id, status, note, admin_id) VALUES (?,?,?,?)', [orderId, status, note, adminId]);
}

async function restoreStock(db, orderId) {
  const [[o]] = await db.query('SELECT stock_restored FROM orders WHERE id = ? FOR UPDATE', [orderId]);
  if (!o || o.stock_restored) return;
  await db.query('UPDATE products p JOIN order_items oi ON oi.product_id = p.id SET p.stock = p.stock + oi.quantity WHERE oi.order_id = ?', [orderId]);
  await db.query('UPDATE orders SET stock_restored = 1 WHERE id = ?', [orderId]);
}

// Cancels an unpaid order and releases its stock. Safe to call twice.
async function cancelUnpaid(db, orderId, paymentStatus, reason) {
  const [[o]] = await db.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [orderId]);
  if (!o || o.status !== 'Payment Pending') return false;
  await db.query("UPDATE orders SET status = 'Cancelled' WHERE id = ?", [orderId]);
  await db.query('UPDATE payments SET status = ?, failure_reason = ? WHERE order_id = ? AND status = ?', [paymentStatus, reason || null, orderId, 'created']);
  await restoreStock(db, orderId);
  await addHistory(db, orderId, 'Cancelled', reason || 'Payment not completed');
  return true;
}

// Marks a verified payment as paid and confirms the order. Idempotent. Returns 'confirmed' | 'already' | 'late'.
async function confirmPaid(db, razorpayOrderId, razorpayPaymentId, signature) {
  const [[pay]] = await db.query('SELECT * FROM payments WHERE razorpay_order_id = ? FOR UPDATE', [razorpayOrderId]);
  if (!pay) return { result: 'unknown' };
  if (pay.status === 'paid') return { result: 'already', orderId: pay.order_id };
  const [[order]] = await db.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [pay.order_id]);
  await db.query('UPDATE payments SET status = ?, razorpay_payment_id = ?, razorpay_signature = ?, failure_reason = NULL WHERE id = ?',
    ['paid', razorpayPaymentId, signature || null, pay.id]);
  if (order.status !== 'Payment Pending') {
    // Money was captured for an order that was already cancelled (e.g. expired). Needs a refund.
    return { result: 'late', orderId: order.id, paymentId: razorpayPaymentId, amount: Number(pay.amount) };
  }
  await db.query("UPDATE orders SET status = 'Confirmed' WHERE id = ?", [order.id]);
  await addHistory(db, order.id, 'Confirmed', 'Payment received');
  if (order.coupon_id) {
    await db.query('INSERT IGNORE INTO coupon_usage (coupon_id, customer_id, order_id, discount_amount) VALUES (?,?,?,?)',
      [order.coupon_id, order.customer_id, order.id, order.discount_amount]);
    await db.query('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [order.coupon_id]);
  }await db.query(
  `UPDATE birthday_coupons
   SET used_at = NOW()
   WHERE coupon_id = ?
   AND customer_id = ?
   AND used_at IS NULL`,
  [order.coupon_id, order.customer_id]
);
  return { result: 'confirmed', orderId: order.id };
}

async function razorpayClient() {
  const { keyId, keySecret } = await settings.razorpay();
  if (!keyId || !keySecret) return null;
  const Razorpay = require('razorpay');
  return { client: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId, keySecret };
}

async function refundPayment(paymentId, amountRupees, note) {
  const rz = await razorpayClient();
  if (!rz) throw new Error('Razorpay is not configured');
  return rz.client.payments.refund(paymentId, { amount: Math.round(amountRupees * 100), notes: { reason: note || 'Order cancelled' } });
}

// Release stock for abandoned checkouts (no payment after 20 minutes).
function startCleanupJob() {
  const run = async () => {
    try {
      const [rows] = await pool.query("SELECT id FROM orders WHERE status = 'Payment Pending' AND created_at < (NOW() - INTERVAL 20 MINUTE)");
      for (const r of rows) {
        const conn = await pool.getConnection();
        try { await conn.beginTransaction(); await cancelUnpaid(conn, r.id, 'cancelled', 'Payment not completed in time'); await conn.commit(); }
        catch (e) { await conn.rollback(); console.error('cleanup failed', e.message); } finally { conn.release(); }
      }
    } catch (e) { console.error('cleanup error', e.message); }
  };
  setInterval(run, 5 * 60 * 1000).unref();
}

module.exports = { PAID_STATUSES, SALE, orderNumber, addHistory, restoreStock, cancelUnpaid, confirmPaid, razorpayClient, refundPayment, startCleanupJob };
