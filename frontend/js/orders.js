(async () => {
  await window.layoutReady; if (!(await requireLogin())) return;
  const root = $('#orders');
  try {
    const { orders } = await api.get('/orders');
    root.innerHTML = orders.length ? orders.map((o) => `<a class="order-row" href="/order-details.html?id=${o.id}"><div class="thumb">${imgTag(o.image, '')}</div><div><strong>Order ${esc(o.order_number)}</strong><br><span class="muted">${fmtDate(o.created_at)} · ${o.item_count} item${o.item_count > 1 ? 's' : ''}</span></div><div style="text-align:right"><strong>${inr(o.total_amount)}</strong><br><span class="status ${esc(o.status)}">${esc(o.status)}</span></div></a>`).join('')
      : '<div class="empty"><h2>No orders yet</h2><p class="muted">Your orders will appear here once you place one.</p><a class="btn" href="/shop.html">Shop now</a></div>';
  } catch (e) { root.innerHTML = `<div class="msg error">${esc(e.message)}</div>`; }
})();
