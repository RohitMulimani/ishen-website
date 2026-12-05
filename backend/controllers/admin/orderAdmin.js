const { pool, withTransaction } = require('../../config/db');
const { HttpError, asyncHandler } = require('../../middleware/errorHandler');
const os = require('../../services/orderService');
const settings = require('../../services/settings');
const v = require('../../utils/validate');

const STATUSES = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];

exports.list = asyncHandler(async (req, res) => {
  const where = []; const params = [];
  const q = String(req.query.search || '').trim();
  if (q) { where.push('(o.order_number LIKE ? OR o.id = ? OR o.customer_name LIKE ?)'); params.push(`%${q}%`, Number(q) || 0, `%${q}%`); }
  if (req.query.status) { where.push('o.status = ?'); params.push(String(req.query.status)); }
  const page = Math.max(1, Number(req.query.page) || 1); const size = 25;
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [[c]] = await pool.query(`SELECT COUNT(*) n FROM orders o ${w}`, params);
  const [rows] = await pool.query(
    `SELECT o.id, o.order_number, o.status, o.customer_name, o.total_amount, o.created_at, (SELECT status FROM payments WHERE order_id = o.id ORDER BY id DESC LIMIT 1) AS payment_status
     FROM orders o ${w} ORDER BY o.id DESC LIMIT ? OFFSET ?`, [...params, size, (page - 1) * size]);
  res.json({ success: true, orders: rows, total: c.n, page, pages: Math.max(1, Math.ceil(c.n / size)) });
});

async function load(id) {
  const [[o]] = await pool.query('SELECT * FROM orders WHERE id = ?', [id]);
  if (!o) throw new HttpError(404, 'Order not found');
  const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [id]);
  const [history] = await pool.query('SELECT h.status, h.note, h.created_at, a.name AS admin_name FROM order_status_history h LEFT JOIN admin_users a ON a.id = h.admin_id WHERE h.order_id = ? ORDER BY h.id', [id]);
  const [[payment]] = await pool.query('SELECT status, razorpay_order_id, razorpay_payment_id, amount, failure_reason, refund_id, created_at FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [id]);
  return { order: o, items, history, payment: payment || null };
}
exports.detail = asyncHandler(async (req, res) => res.json({ success: true, ...(await load(Number(req.params.id) || 0)) }));

exports.updateStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0; const status = v.oneOf(req.body.status, STATUSES, 'status');
  const note = v.str(req.body.note, 'Note', { optional: true, max: 250 });
  let refundMsg = null;
  const info = await withTransaction(async (conn) => {
    const [[o]] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (!o) throw new HttpError(404, 'Order not found');
    if (o.status === 'Payment Pending') throw new HttpError(400, 'This order is waiting for payment and cannot be updated yet');
    if (o.status === 'Cancelled') throw new HttpError(400, 'Cancelled orders cannot be changed');
    if (o.status === 'Delivered' && status !== 'Delivered') throw new HttpError(400, 'Delivered orders cannot be changed');
    if (status === 'Cancelled') await os.restoreStock(conn, id);
    await conn.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    await os.addHistory(conn, id, status, note, req.admin.id);
    const [[pay]] = await conn.query("SELECT razorpay_payment_id, amount FROM payments WHERE order_id = ? AND status = 'paid' LIMIT 1", [id]);
    return { cancelled: status === 'Cancelled', pay };
  });
  // Refund after the DB commit so a gateway hiccup never blocks the cancellation.
  if (info.cancelled && info.pay) {
    try {
      const r = await os.refundPayment(info.pay.razorpay_payment_id, Number(info.pay.amount), 'Order cancelled by store');
      await pool.query("UPDATE payments SET status = 'refunded', refund_id = ? WHERE razorpay_payment_id = ?", [r.id, info.pay.razorpay_payment_id]);
      await pool.query('INSERT INTO order_status_history (order_id, status, note, admin_id) VALUES (?,?,?,?)', [id, 'Cancelled', 'Refund initiated via Razorpay', req.admin.id]);
      refundMsg = 'Refund initiated via Razorpay.';
    } catch (e) { console.error('Refund failed', e.message); refundMsg = 'Order cancelled, but the automatic refund failed. Please refund from the Razorpay dashboard.'; }
  }
  res.json({ success: true, message: refundMsg });
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

exports.invoice = asyncHandler(async (req, res) => {
  const { order: o, items, payment } = await load(Number(req.params.id) || 0);
  const s = await settings.publicSettings();
  const date = new Date(o.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'");
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Invoice ${esc(o.order_number)}</title>
<style>body{font-family:Georgia,serif;color:#222;max-width:760px;margin:2rem auto;padding:0 1.25rem}h1{letter-spacing:.3em;margin:0}table{width:100%;border-collapse:collapse;margin:1.5rem 0}
th,td{padding:.6rem;border-bottom:1px solid #ddd;text-align:left}td.r,th.r{text-align:right}.meta{display:flex;justify-content:space-between;gap:2rem;flex-wrap:wrap;margin-top:1.5rem}
.tot td{border:0;padding:.25rem .6rem}.grand td{font-weight:bold;border-top:2px solid #222;font-size:1.1rem}small{color:#666}button{margin-top:1rem;padding:.6rem 1.4rem}@media print{button{display:none}}</style></head><body>
<h1>${esc(s.site_name)}</h1><small>${esc(s.tagline)}<br>${esc(s.contact_address)} · ${esc(s.contact_email)} · ${esc(s.contact_phone)}</small>
<div class="meta"><div><strong>Invoice</strong><br>Order ${esc(o.order_number)}<br>Date ${esc(date)}<br>Payment: ${esc(payment ? payment.status : 'n/a')}${payment && payment.razorpay_payment_id ? '<br><small>Ref ' + esc(payment.razorpay_payment_id) + '</small>' : ''}</div>
<div><strong>Billed &amp; shipped to</strong><br>${esc(o.customer_name)}<br>${esc(o.ship_address)}<br>${esc(o.ship_city)}, ${esc(o.ship_state)} ${esc(o.ship_pincode)}<br>${esc(o.customer_mobile)}<br>${esc(o.customer_email)}</div></div>
<table><thead><tr><th>Item</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Total</th></tr></thead><tbody>
${items.map((i) => `<tr><td>${esc(i.product_name)} (50 ml)</td><td class="r">${inr(i.unit_price)}</td><td class="r">${i.quantity}</td><td class="r">${inr(i.line_total)}</td></tr>`).join('')}</tbody></table>
<table class="tot"><tr><td></td><td class="r">Subtotal</td><td class="r">${inr(o.subtotal)}</td></tr>
${Number(o.discount_amount) ? `<tr><td></td><td class="r">Coupon ${esc(o.coupon_code)}</td><td class="r">− ${inr(o.discount_amount)}</td></tr>` : ''}
<tr><td></td><td class="r">Delivery (${esc(o.ship_state)})</td><td class="r">${inr(o.delivery_charge)}</td></tr>
<tr class="grand"><td></td><td class="r">Total paid</td><td class="r">${inr(o.total_amount)}</td></tr></table>
<small>All prices are inclusive of applicable taxes. This is a computer-generated invoice.</small><br><button onclick="print()">Print invoice</button></body></html>`);
});
