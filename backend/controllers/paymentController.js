const crypto = require('crypto');
const { pool, withTransaction } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const settings = require('../services/settings');
const os = require('../services/orderService');

const safeEqual = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function handleLate(outcome) {
  if (outcome.result !== 'late') return;
  try {
    const r = await os.refundPayment(outcome.paymentId, outcome.amount, 'Order expired before payment');
    await pool.query("UPDATE payments SET status = 'refunded', refund_id = ? WHERE razorpay_payment_id = ?", [r.id, outcome.paymentId]);
  } catch (e) { console.error('AUTO-REFUND NEEDED for payment', outcome.paymentId, e.message); }
}

exports.verify = asyncHandler(async (req, res) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
  if (!oid || !pid || !sig) throw new HttpError(400, 'Incomplete payment details');
  const { keySecret } = await settings.razorpay();
  const expected = crypto.createHmac('sha256', keySecret).update(`${oid}|${pid}`).digest('hex');
  if (!safeEqual(expected, sig)) throw new HttpError(400, 'Payment verification failed');

  const outcome = await withTransaction(async (conn) => {
    const [[own]] = await conn.query('SELECT o.customer_id, o.id FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.razorpay_order_id = ?', [oid]);
    if (!own || own.customer_id !== req.customer.id) throw new HttpError(404, 'Order not found'); // ownership
    return { ...(await os.confirmPaid(conn, oid, pid, sig)), orderId: own.id };
  });
  await handleLate(outcome);
  if (outcome.result === 'late') throw new HttpError(409, 'This order had expired. Your payment will be refunded automatically.');
  res.json({ success: true, orderId: outcome.orderId, alreadyProcessed: outcome.result === 'already' });
});

// Customer closed the Razorpay window or the payment failed.
exports.fail = asyncHandler(async (req, res) => {
  const { razorpay_order_id: oid, reason, cancelled } = req.body || {};
  if (!oid) throw new HttpError(400, 'Missing order');
  await withTransaction(async (conn) => {
    const [[own]] = await conn.query('SELECT o.id, o.customer_id, p.status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.razorpay_order_id = ? FOR UPDATE', [oid]);
    if (!own || own.customer_id !== req.customer.id) throw new HttpError(404, 'Order not found');
    if (own.status === 'paid') return; // never undo a successful payment
    await os.cancelUnpaid(conn, own.id, cancelled ? 'cancelled' : 'failed', String(reason || (cancelled ? 'Payment cancelled by customer' : 'Payment failed')).slice(0, 250));
  });
  res.json({ success: true });
});

// Razorpay server-to-server webhook (set URL: https://yourdomain/api/payments/webhook, events: payment.captured, order.paid)
exports.webhook = asyncHandler(async (req, res) => {
  const { webhookSecret } = await settings.razorpay();
  if (!webhookSecret) return res.status(503).json({ success: false, message: 'Webhook not configured' });
  const raw = req.body; // Buffer (express.raw)
  const expected = crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');
  if (!safeEqual(expected, req.get('x-razorpay-signature') || '')) return res.status(400).json({ success: false });
  const evt = JSON.parse(raw.toString('utf8'));
  const pay = evt.payload && evt.payload.payment && evt.payload.payment.entity;
  if (pay && (evt.event === 'payment.captured' || evt.event === 'order.paid') && pay.order_id) {
    const outcome = await withTransaction((conn) => os.confirmPaid(conn, pay.order_id, pay.id, null));
    await handleLate(outcome);
  }
  res.json({ success: true });
});
