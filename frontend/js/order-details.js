const dt = (d) => {
  if (!d) return '';
  const value = String(d);
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;

  return new Date(normalized).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  });
};
(async () => {
  await window.layoutReady; if (!(await requireLogin())) return;
  const root = $('#order'); const params = new URLSearchParams(location.search);
  let d; try { d = await api.get('/orders/' + (+params.get('id') || 0)); } catch (e) { root.innerHTML = `<div class="empty"><h2>Order not found</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="/orders.html">My orders</a></div>`; return; }
  const o = d.order; const steps = ['Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered']; const at = steps.indexOf(o.status);
  const fixed = o.status === 'Payment Pending' ? '<div class="msg">We are waiting for your payment confirmation. If money was deducted, this will update within a few minutes.</div>' : o.status === 'Cancelled' ? '<div class="msg error">This order was cancelled. If you paid, the refund goes back to your original payment method (usually 5–7 working days).</div>' : '';
  root.innerHTML = `${params.get('placed') ? `<div class="msg ok"><strong>Thank you! Your order is confirmed.</strong> A payment of ${inr(o.total_amount)} was received.</div>` : ''}
  <div class="section-head"><div><h1 style="font-size:var(--step-2);margin:0">Order ${esc(o.order_number)}</h1><span class="muted">Placed on ${fmtDate(o.created_at)}</span></div><span class="status ${esc(o.status)}">${esc(o.status)}</span></div>${fixed}
  ${at >= 0 ? `<div class="progress" aria-label="Order progress">${steps.map((s, i) => `<div class="${i <= at ? 'done' : ''}">${s}</div>`).join('')}</div>` : ''}
  <div class="cart-layout"><div><h2 style="font-size:1.5rem">Items</h2>${d.items.map((i) => `<div class="line"><a class="line-img" href="${i.slug ? '/product.html?p=' + encodeURIComponent(i.slug) : '#'}">${imgTag(i.product_image, i.product_name)}</a><div><h3>${esc(i.product_name)}</h3><span class="muted">50 ml · ${inr(i.unit_price)} × ${i.quantity}</span>
    ${i.can_review ? `<br><a class="link-gold" href="/product.html?p=${encodeURIComponent(i.slug || '')}#reviews">Write a review</a>` : i.review_id ? '<br><span class="muted">Reviewed</span>' : ''}</div><strong>${inr(i.line_total)}</strong></div>`).join('')}
    <h2 style="font-size:1.5rem;margin-top:2rem">Tracking</h2><ul class="track">${[...d.history].reverse().map((h) => `<li><strong>${esc(h.status)}</strong>${h.note ? ` <span class="muted">· ${esc(h.note)}</span>` : ''}<br><small class="muted">${dt(h.created_at)}</small></li>`).join('')}</ul></div>
  <aside class="summary"><h3>Summary</h3><div class="sum-row"><span>Subtotal</span><span>${inr(o.subtotal)}</span></div>${+o.discount_amount ? `<div class="sum-row disc"><span>Coupon ${esc(o.coupon_code)}</span><span>− ${inr(o.discount_amount)}</span></div>` : ''}
  <div class="sum-row"><span>Delivery</span><span>${inr(o.delivery_charge)}</span></div><div class="sum-row total"><span>Total</span><span>${inr(o.total_amount)}</span></div>
  <p class="muted" style="margin-top:1rem">Payment: ${esc(d.payment ? d.payment.status : 'n/a')}</p><h3 style="font-size:1.2rem;margin-top:1rem">Delivering to</h3><p>${esc(o.customer_name)}<br>${esc(o.ship_address)}<br>${esc(o.ship_city)}, ${esc(o.ship_state)} ${esc(o.ship_pincode)}<br>${esc(o.customer_mobile)}</p></aside></div>`;
  if (params.get('placed')) Cart.clear();
})();
