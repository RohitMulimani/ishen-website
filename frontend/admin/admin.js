/* ISHEN admin panel (vanilla JS, hash-routed). Uses helpers from /js/app.js. */

const A = {
  request: (method, u, b) => api.request(method, u, b, '/api/admin'),
  get: (u) => api.request('GET', u, undefined, '/api/admin'),
  post: (u, b) => api.request('POST', u, b, '/api/admin'),
  put: (u, b) => api.request('PUT', u, b, '/api/admin'),
  patch: (u, b) => api.request('PATCH', u, b, '/api/admin'),
  del: (u) => api.request('DELETE', u, undefined, '/api/admin')
};

const view = $('#view'); let me;
const ROUTES = [['dashboard', 'Dashboard'], ['products', 'Products'], ['orders', 'Orders'], ['customers', 'Customers'], ['reviews', 'Reviews'], ['coupons', 'Coupons'], ['homepage', 'Homepage'], ['testimonials', 'Testimonials'], ['reports', 'Sales reports'], ['messages', 'Messages'], ['settings', 'Settings']];
const errBox = (e) => `<div class="msg error">${esc(e.message)}</div>`;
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
const day = (d) => String(d).slice(0, 10);
const yn = (v) => (v ? 'Yes' : 'No');
const table = (cols, rows, { click } = {}) => `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map((c) => `<th class="${c.r ? 'r' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r, i) => `<tr ${click ? `class="click" data-i="${i}"` : ''}>${cols.map((c) => `<td class="${c.r ? 'r' : ''}">${c.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="muted">Nothing here yet.</td></tr>`}</tbody></table></div>`;
const thumb = (u) => (u ? `<img class="thumb-s" src="${esc(u)}" alt="">` : '<div class="thumb-s ph" style="display:grid;place-items:center">ISHEN</div>');
const field = (label, input, help) => `<div class="field"><label>${label}</label>${input}${help ? `<p class="help">${help}</p>` : ''}</div>`;
const inp = (name, val = '', attrs = '') => `<input name="${name}" value="${esc(val)}" ${attrs}>`;
const chk = (name, label, on) => `<label class="chk"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${label}</label>`;

function modal(title, html, onMount) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="x" aria-label="Close">×</button><h2>${esc(title)}</h2><div class="mbody">${html}</div></div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', esc_); }; const esc_ = (e) => { if (e.key === 'Escape') close(); };
  bg.querySelector('.x').onclick = close; bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); }); document.addEventListener('keydown', esc_);
  document.body.append(bg); if (onMount) onMount(bg.querySelector('.mbody'), close); return { close, el: bg.querySelector('.mbody') };
}
// Binds a form: collects FormData (so file inputs work), shows errors inline.
function bindForm(form, submit, close) {
  form.onsubmit = async (e) => { e.preventDefault(); const b = form.querySelector('button.btn:not([type=button])'); const m = form.querySelector('.fmsg'); if (b) b.disabled = true; if (m) m.innerHTML = '';
    try { await submit(new FormData(form)); if (close) close(); } catch (x) { if (m) m.innerHTML = errBox(x); if (b) b.disabled = false; } };
}
const fd2json = (fd) => { const o = {}; for (const [k, v] of fd.entries()) o[k] = v; return o; };

/* ---------- Dashboard ---------- */
function barChart(rows, lab, val) {
  if (!rows.length) return '<p class="muted">No sales yet.</p>';
  const W = 600, H = 220, pad = 28, max = Math.max(...rows.map((r) => Number(r[val])), 1), bw = (W - pad * 2) / rows.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly sales chart">${rows.map((r, i) => { const h = (Number(r[val]) / max) * (H - 60); const x = pad + i * bw + bw * 0.18;
    return `<g><rect x="${x}" y="${H - 30 - h}" width="${bw * 0.64}" height="${Math.max(h, 1)}"><title>${esc(r[lab])}: ${inr(r[val])}</title></rect><text x="${x + bw * 0.32}" y="${H - 14}" text-anchor="middle">${esc(String(r[lab]).slice(2))}</text><text x="${x + bw * 0.32}" y="${H - 36 - h}" text-anchor="middle">${Number(r[val]) >= 1000 ? Math.round(r[val] / 1000) + 'k' : Math.round(r[val])}</text></g>`; }).join('')}</svg>`;
}
async function dashboard() {
  const d = await A.get('/dashboard'); const t = d.totals;
  view.innerHTML = `<h1>Dashboard</h1><div class="stats"><div class="stat"><span>Total revenue</span><strong>${inr(t.revenue)}</strong></div><div class="stat"><span>Total orders</span><strong>${t.orders}</strong></div><div class="stat"><span>Products sold</span><strong>${t.productsSold}</strong></div><div class="stat"><span>Customers</span><strong>${t.customers}</strong></div></div>
  <div class="panel"><h2>Monthly sales (last 12 months)</h2>${barChart(d.monthly, 'label', 'revenue')}</div>
  <div class="two"><div class="panel"><h2>Daily sales summary (7 days)</h2>${table([{ h: 'Day', f: (r) => day(r.day) }, { h: 'Orders', r: 1, f: (r) => r.orders }, { h: 'Revenue', r: 1, f: (r) => inr(r.revenue) }], d.daily)}</div>
  <div class="panel"><h2>Best-selling perfumes</h2>${table([{ h: 'Perfume', f: (r) => esc(r.product_name) }, { h: 'Units', r: 1, f: (r) => r.units }, { h: 'Revenue', r: 1, f: (r) => inr(r.revenue) }], d.best)}</div></div>
  <div class="panel"><h2>Recent orders</h2>${table([{ h: 'Order', f: (r) => esc(r.order_number) }, { h: 'Customer', f: (r) => esc(r.customer_name) }, { h: 'Status', f: (r) => `<span class="status ${esc(r.status)}">${esc(r.status)}</span>` }, { h: 'Total', r: 1, f: (r) => inr(r.total_amount) }, { h: 'Date', f: (r) => dt(r.created_at) }], d.recent, { click: 1 })}</div>`;
  $$('tr.click', view).forEach((tr) => tr.onclick = () => orderModal(d.recent[tr.dataset.i].id));
}

/* ---------- Products ---------- */
async function products() {
  const { products: list } = await A.get('/products');
  view.innerHTML = `<h1>Products</h1><div class="toolbar"><button class="btn sm" id="add">Add product</button><span class="muted">Tick Featured to show a perfume on the homepage. Best sellers are picked automatically from real sales; tick Best seller to also force one in.</span></div>
  <div class="panel">${table([{ h: '', f: (p) => thumb(p.image) }, { h: 'Name', f: (p) => `<strong>${esc(p.name)}</strong>` }, { h: 'Price', r: 1, f: (p) => `${inr(p.price)}<br><s class="muted">${inr(p.mrp)}</s>` }, { h: 'Stock', r: 1, f: (p) => (p.stock < 1 ? '<span class="stock out">0</span>' : p.stock) }, { h: 'Sold', r: 1, f: (p) => p.sold },
    ...[['is_active', 'Active'], ['is_featured', 'Featured'], ['is_best_seller', 'Best seller']].map(([k, h]) => ({ h, f: (p) => `<input type="checkbox" data-tg="${k}" data-id="${p.id}" ${p[k] ? 'checked' : ''} aria-label="${h} ${esc(p.name)}" style="width:18px;height:18px;accent-color:#0f0e0d">` })),
    { h: '', f: (p) => `<button class="btn btn--ghost sm" data-edit="${p.id}">Edit</button> <button class="btn danger sm" data-del="${p.id}">Delete</button>` }], list)}</div>`;
  $('#add').onclick = () => productModal();
  view.onchange = async (e) => { const t = e.target; if (!t.dataset.tg) return; try { await A.patch(`/products/${t.dataset.id}/toggle`, { field: t.dataset.tg, value: t.checked }); toast('Updated'); } catch (x) { toast(x.message, 'error'); t.checked = !t.checked; } };
  view.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.edit) productModal(+b.dataset.edit);
    if (b.dataset.del && confirm('Delete this product? If it has past orders it will be deactivated instead.')) { try { const r = await A.del('/products/' + b.dataset.del); toast(r.deactivated ? 'Product has orders, so it was deactivated' : 'Product deleted'); products(); } catch (x) { toast(x.message, 'error'); } } };
}
async function productModal(id) {
  let p = { is_active: 1, stock: 0 }, images = [];
  if (id) ({ product: p, images } = await A.get('/products/' + id));
  const draw = () => `<form id="pf"><div class="imgs">${images.map((i, n) => `<figure><img src="${esc(i.image_url)}" alt=""><figcaption>${n === 0 ? '<strong>Main</strong>' : `<button type="button" class="p" data-main="${i.id}">Make main</button>`}<button type="button" data-rm="${i.id}">Remove</button></figcaption></figure>`).join('')}</div>
    ${field('Perfume name', inp('name', p.name, 'required maxlength="150"'))}${field('Description', `<textarea name="description" maxlength="5000">${esc(p.description || '')}</textarea>`, 'Fragrance notes, family and occasions can live inside your product photos.')}
    <div class="row2">${field('MRP (₹)', inp('mrp', p.mrp, 'type="number" min="1" step="0.01" required'))}${field('Selling price (₹)', inp('price', p.price, 'type="number" min="1" step="0.01" required'))}</div>
    ${field('Stock quantity', inp('stock', p.stock, 'type="number" min="0" step="1" required'))}
    ${field(id ? 'Add more images' : 'Product images', '<input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple>', 'JPG, PNG or WebP, up to 5 MB each, 8 at a time. The first image is the main one.')}
    ${chk('is_active', 'Active (visible in shop)', p.is_active)}${chk('is_featured', 'Featured on homepage', p.is_featured)}${chk('is_best_seller', 'Mark as best seller', p.is_best_seller)}
    <div class="fmsg"></div><button class="btn">${id ? 'Save changes' : 'Create product'}</button></form>`;
  const m = modal(id ? 'Edit product' : 'Add product', '');
  const mount = () => { m.el.innerHTML = draw(); bindForm($('#pf', m.el), async (fd) => { id ? await A.request('PUT', '/products/' + id, fd, '/api/admin') : await api.request('POST', '/products', fd, '/api/admin'); toast('Saved'); products(); }, m.close);
    m.el.onclick = async (e) => { const b = e.target.closest('button[data-rm],button[data-main]'); if (!b) return;
      try { if (b.dataset.rm) await A.del(`/products/${id}/images/${b.dataset.rm}`); else await A.put(`/products/${id}/images/${b.dataset.main}/primary`, {}); images = (await A.get('/products/' + id)).images; mount(); products(); } catch (x) { toast(x.message, 'error'); } }; };
  mount();
}

/* ---------- Orders ---------- */
const STATUSES = ['Payment Pending', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];
async function orders(page = 1) {
  const q = view.dataset.q || '', st = view.dataset.st || '';
  const d = await A.get(`/orders?page=${page}&search=${encodeURIComponent(q)}&status=${encodeURIComponent(st)}`);
  view.innerHTML = `<h1>Orders</h1><form class="toolbar" id="of"><input class="input" id="oq" placeholder="Search order ID or customer" value="${esc(q)}" aria-label="Search orders"><select class="input" id="os" aria-label="Status"><option value="">All statuses</option>${STATUSES.map((s) => `<option ${s === st ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn sm">Search</button></form>
  <div class="panel">${table([{ h: 'Order', f: (o) => `<strong>${esc(o.order_number)}</strong>` }, { h: 'Customer', f: (o) => esc(o.customer_name) }, { h: 'Date', f: (o) => dt(o.created_at) }, { h: 'Payment', f: (o) => esc(o.payment_status || '-') }, { h: 'Status', f: (o) => `<span class="status ${esc(o.status)}">${esc(o.status)}</span>` }, { h: 'Total', r: 1, f: (o) => inr(o.total_amount) }], d.orders, { click: 1 })}
  <div class="toolbar" style="margin:1rem 0 0"><span class="muted">${d.total} orders · page ${d.page} of ${d.pages}</span><span class="grow"></span><button class="btn btn--ghost sm" id="prev" ${d.page <= 1 ? 'disabled' : ''}>Previous</button><button class="btn btn--ghost sm" id="next" ${d.page >= d.pages ? 'disabled' : ''}>Next</button></div></div>`;
  $('#of').onsubmit = (e) => { e.preventDefault(); view.dataset.q = $('#oq').value; view.dataset.st = $('#os').value; orders(1); };
  $('#prev').onclick = () => orders(d.page - 1); $('#next').onclick = () => orders(d.page + 1);
  $$('tr.click', view).forEach((tr) => tr.onclick = () => orderModal(d.orders[tr.dataset.i].id, () => orders(d.page)));
}
async function orderModal(id, refresh) {
  const d = await A.get('/orders/' + id); const o = d.order; const locked = ['Payment Pending', 'Cancelled', 'Delivered'].includes(o.status);
  modal('Order ' + o.order_number, `<p><span class="status ${esc(o.status)}">${esc(o.status)}</span> · ${dt(o.created_at)} · Payment: <strong>${esc(d.payment ? d.payment.status : 'n/a')}</strong> ${d.payment && d.payment.razorpay_payment_id ? `<small class="muted">(${esc(d.payment.razorpay_payment_id)})</small>` : ''}</p>
  <div class="two"><div><h3>Customer</h3><p>${esc(o.customer_name)}<br>${esc(o.customer_email)}<br>${esc(o.customer_mobile)}</p></div><div><h3>Shipping address</h3><p>${esc(o.ship_address)}<br>${esc(o.ship_city)}, ${esc(o.ship_state)} ${esc(o.ship_pincode)}</p></div></div>
  ${table([{ h: 'Item', f: (i) => esc(i.product_name) }, { h: 'Price', r: 1, f: (i) => inr(i.unit_price) }, { h: 'Qty', r: 1, f: (i) => i.quantity }, { h: 'Total', r: 1, f: (i) => inr(i.line_total) }], d.items)}
  <p style="text-align:right;margin-top:.75rem">Subtotal ${inr(o.subtotal)}${+o.discount_amount ? ` · Coupon ${esc(o.coupon_code)} −${inr(o.discount_amount)}` : ''} · Delivery ${inr(o.delivery_charge)}<br><strong style="font-size:1.2rem">Total ${inr(o.total_amount)}</strong></p>
  ${locked ? (o.status === 'Payment Pending' ? '<div class="msg">Waiting for payment. It cannot be updated until payment is verified.</div>' : '') : `<form id="sf" class="panel" style="margin-top:1rem"><h3>Update status</h3><div class="row2">${field('New status', `<select name="status">${STATUSES.filter((s) => s !== 'Payment Pending' && s !== o.status).map((s) => `<option>${s}</option>`).join('')}</select>`)}${field('Note (optional)', inp('note', '', 'maxlength="250" placeholder="e.g. courier and tracking number"'))}</div><div class="fmsg"></div><button class="btn sm">Update</button></form>`}
  <h3>History</h3><ul class="track">${d.history.slice().reverse().map((h) => `<li><strong>${esc(h.status)}</strong>${h.note ? ` · ${esc(h.note)}` : ''}${h.admin_name ? ` <small class="muted">by ${esc(h.admin_name)}</small>` : ''}<br><small class="muted">${dt(h.created_at)}</small></li>`).join('')}</ul>
  <a class="btn btn--ghost sm" href="/api/admin/orders/${o.id}/invoice" target="_blank" rel="noopener">Generate invoice</a>`, (el, close) => {
    const f = $('#sf', el); if (f) bindForm(f, async (fd) => { const b = fd2json(fd); if (b.status === 'Cancelled' && !confirm('Cancel this order? Stock is restored and a paid order is refunded through Razorpay.')) throw new Error('Not cancelled'); const r = await A.put(`/orders/${id}/status`, b); toast(r.message || 'Status updated'); if (refresh) refresh(); else route(); }, close);
  });
}

/* ---------- Customers ---------- */
async function customers() {
  const q = view.dataset.cq || ''; const { customers: list } = await A.get('/customers?search=' + encodeURIComponent(q));
  view.innerHTML = `<h1>Customers</h1><form class="toolbar" id="cf"><input class="input" id="cq" placeholder="Search name, email or mobile" value="${esc(q)}"><button class="btn sm">Search</button></form><div class="panel">${table([{ h: 'Name', f: (c) => `<strong>${esc(c.name)}</strong>` }, { h: 'Email', f: (c) => esc(c.email) }, { h: 'Mobile', f: (c) => esc(c.mobile) }, { h: 'Address', f: (c) => esc(c.address || '-') }, { h: 'Orders', r: 1, f: (c) => c.total_orders }, { h: 'Total spent', r: 1, f: (c) => inr(c.total_spent) }], list, { click: 1 })}</div>`;
  $('#cf').onsubmit = (e) => { e.preventDefault(); view.dataset.cq = $('#cq').value; customers(); };
  $$('tr.click', view).forEach((tr) => tr.onclick = async () => { const d = await A.get('/customers/' + list[tr.dataset.i].id);
    modal(d.customer.name, `<p>${esc(d.customer.email)} · ${esc(d.customer.mobile)}<br><small class="muted">Joined ${dt(d.customer.created_at)}</small></p><h3>Addresses</h3>${d.addresses.length ? d.addresses.map((a) => `<p>${esc(a.address_line)}, ${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}</p>`).join('') : '<p class="muted">None saved.</p>'}<h3>Order history</h3>${table([{ h: 'Order', f: (o) => esc(o.order_number) }, { h: 'Date', f: (o) => dt(o.created_at) }, { h: 'Status', f: (o) => esc(o.status) }, { h: 'Total', r: 1, f: (o) => inr(o.total_amount) }], d.orders)}`); });
}

/* ---------- Reviews ---------- */
async function reviews() {
  const st = view.dataset.rs || 'pending'; const { reviews: list } = await A.get('/reviews?status=' + st);
  view.innerHTML = `<h1>Reviews</h1><div class="tabs sm">${['pending', 'approved', 'rejected'].map((s) => `<button data-s="${s}" aria-selected="${s === st}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div><div class="panel">${table([{ h: 'Perfume', f: (r) => esc(r.product_name) }, { h: 'Customer', f: (r) => esc(r.customer_name) }, { h: 'Rating', f: (r) => stars(r.rating) }, { h: 'Review', f: (r) => `<div style="min-width:220px;max-width:420px">${esc(r.comment)}</div>` }, { h: 'Date', f: (r) => day(r.created_at) },
    { h: '', f: (r) => `${r.status !== 'approved' ? `<button class="btn sm" data-a="approved" data-id="${r.id}">Approve</button> ` : ''}${r.status !== 'rejected' ? `<button class="btn btn--ghost sm" data-a="rejected" data-id="${r.id}">Reject</button> ` : ''}<button class="btn danger sm" data-a="del" data-id="${r.id}">Delete</button>` }], list)}</div>`;
  view.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) { view.dataset.rs = b.dataset.s; return reviews(); }
    if (!b.dataset.a) return; try { if (b.dataset.a === 'del') { if (!confirm('Delete this review permanently?')) return; await A.del('/reviews/' + b.dataset.id); } else await A.put('/reviews/' + b.dataset.id, { status: b.dataset.a }); reviews(); } catch (x) { toast(x.message, 'error'); } };
}

/* ---------- Coupons ---------- */
async function coupons() {
  const { coupons: list } = await A.get('/coupons');
  view.innerHTML = `<h1>Coupons</h1><div class="toolbar"><button class="btn sm" id="add">Create coupon</button></div><div class="panel">${table([{ h: 'Code', f: (c) => `<strong>${esc(c.code)}</strong>` }, { h: 'Discount', f: (c) => (c.discount_type === 'percent' ? c.discount_value + '%' : inr(c.discount_value)) + (c.max_discount ? `<br><small class="muted">max ${inr(c.max_discount)}</small>` : '') }, { h: 'Min order', r: 1, f: (c) => inr(c.min_order_value) }, { h: 'Used', r: 1, f: (c) => `${c.used_count}${c.usage_limit ? ' / ' + c.usage_limit : ''}` }, { h: 'Expires', f: (c) => (c.expires_at ? day(c.expires_at) : 'Never') }, { h: 'Active', f: (c) => yn(c.is_active) },
    { h: '', f: (c) => `<button class="btn btn--ghost sm" data-edit="${c.id}">Edit</button> <button class="btn danger sm" data-del="${c.id}">Delete</button>` }], list)}</div>`;
  const form = (c = { discount_type: 'percent', is_active: 1 }) => modal(c.id ? 'Edit coupon' : 'Create coupon', `<form id="cf">${field('Code', inp('code', c.code, 'required maxlength="40" style="text-transform:uppercase"'))}<div class="row2">${field('Type', `<select name="discount_type"><option value="percent" ${c.discount_type === 'percent' ? 'selected' : ''}>Percentage (%)</option><option value="fixed" ${c.discount_type === 'fixed' ? 'selected' : ''}>Fixed amount (₹)</option></select>`)}${field('Discount value', inp('discount_value', c.discount_value, 'type="number" min="1" step="0.01" required'))}</div>
    <div class="row2">${field('Minimum order value (₹)', inp('min_order_value', c.min_order_value || 0, 'type="number" min="0" step="1"'))}${field('Maximum discount (₹)', inp('max_discount', c.max_discount || '', 'type="number" min="1" step="1"'), 'Optional. Useful for percentage coupons.')}</div>
    <div class="row2">${field('Expiry date', inp('expires_at', c.expires_at ? day(c.expires_at) : '', 'type="date"'), 'Leave empty for no expiry.')}${field('Usage limit', inp('usage_limit', c.usage_limit || '', 'type="number" min="1" step="1"'), 'Total number of orders. Empty = unlimited.')}</div>
    ${chk('is_active', 'Active', c.is_active)}<div class="fmsg"></div><button class="btn">Save coupon</button></form>`, (el, close) => bindForm($('#cf', el), async (fd) => { const b = fd2json(fd); b.is_active = !!b.is_active; c.id ? await A.put('/coupons/' + c.id, b) : await A.post('/coupons', b); toast('Saved'); coupons(); }, close));
  $('#add').onclick = () => form();
  view.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.edit) form(list.find((c) => c.id === +b.dataset.edit)); if (b.dataset.del && confirm('Delete this coupon? Coupons already used on orders are deactivated instead.')) { const r = await A.del('/coupons/' + b.dataset.del); toast(r.deactivated ? 'Coupon was used, so it was deactivated' : 'Deleted'); coupons(); } };
}

/* ---------- Homepage: banners + Instagram ---------- */
async function homepage() {
  const [b, ig] = await Promise.all([A.get('/banners'), A.get('/instagram')]);
  view.innerHTML = `<h1>Homepage</h1><p class="muted">Featured perfumes are chosen in <a class="link-gold" href="#products">Products</a>; testimonials in <a class="link-gold" href="#testimonials">Testimonials</a>. With no banners, a default hero is shown.</p>
  <div class="panel"><div class="toolbar"><h2 style="margin:0">Hero banners</h2><span class="grow"></span><button class="btn sm" id="addb">Add banner</button></div>${table([{ h: '', f: (r) => thumb(r.image_url) }, { h: 'Heading', f: (r) => esc(r.heading || '-') }, { h: 'Button', f: (r) => esc(r.button_text || '-') + `<br><small class="muted">${esc(r.button_link || '')}</small>` }, { h: 'Order', r: 1, f: (r) => r.sort_order }, { h: 'Active', f: (r) => yn(r.is_active) }, { h: '', f: (r) => `<button class="btn btn--ghost sm" data-eb="${r.id}">Edit</button> <button class="btn danger sm" data-db="${r.id}">Delete</button>` }], b.items)}</div>
  <div class="panel"><div class="toolbar"><h2 style="margin:0">Instagram gallery</h2><span class="grow"></span><button class="btn sm" id="addi">Add post</button></div><p class="help" style="margin-bottom:1rem">Upload a screenshot or the post image, and paste the post's link. Clicking it on the website opens that post on Instagram.</p>${table([{ h: '', f: (r) => thumb(r.image_url) }, { h: 'Link', f: (r) => `<a class="link-gold" href="${esc(r.post_url)}" target="_blank" rel="noopener">${esc(r.post_url.slice(0, 50))}</a>` }, { h: 'Caption', f: (r) => esc(r.caption || '-') }, { h: 'Order', r: 1, f: (r) => r.sort_order }, { h: 'Active', f: (r) => yn(r.is_active) }, { h: '', f: (r) => `<button class="btn btn--ghost sm" data-ei="${r.id}">Edit</button> <button class="btn danger sm" data-di="${r.id}">Delete</button>` }], ig.items)}</div>`;
  const imgForm = (title, path, fields, row, reload) => {
  const isBanner = path === '/banners';

  return modal(title, `<form id="mf">
    ${fields(row)}

    ${field('Desktop Image', '<input type="file" name="image" accept="image/jpeg,image/png,image/webp">', row.id ? 'Leave empty to keep the current image.' : 'Required. JPG, PNG or WebP, up to 5 MB.')}

    ${row.image_url ? `<img src="${esc(row.image_url)}" alt="" style="max-width:160px;margin-bottom:1rem">` : ''}

    ${isBanner ? `
      ${field('Mobile Image (Optional)', '<input type="file" name="mobile_image" accept="image/jpeg,image/png,image/webp">', 'Upload a separate image for mobile screens. JPG, PNG or WebP, up to 5 MB.')}
      ${row.mobile_image_url ? `<img src="${esc(row.mobile_image_url)}" alt="" style="max-width:160px;margin-bottom:1rem">` : ''}
    ` : ''}

    ${field('Display order', inp('sort_order', row.sort_order || 0, 'type="number" min="0"'), 'Lower numbers show first.')}
    ${chk('is_active', 'Active', row.id ? row.is_active : 1)}
    <div class="fmsg"></div>
    <button class="btn">Save</button>
  </form>`,
    (el, close) => bindForm($('#mf', el), async (fd) => {
      row.id
        ? await api.request('PUT', `${path}/${row.id}`, fd, '/api/admin')
        : await api.request('POST', path, fd, '/api/admin');

      toast('Saved');
      reload();
    }, close)
  );
};
  const bf = (r) => field('Heading', inp('heading', r.heading, 'maxlength="150"')) + field('Description', inp('description', r.description, 'maxlength="300"')) + `<div class="row2">${field('Button text', inp('button_text', r.button_text || 'Shop Now', 'maxlength="40"'))}${field('Button destination', inp('button_link', r.button_link || '/shop.html', 'placeholder="/shop.html"'), 'A page like /shop.html or a full https:// link.')}</div>`;
  const igf = (r) => field('Instagram post link', inp('post_url', r.post_url, 'required placeholder="https://www.instagram.com/p/..."')) + field('Caption (optional)', inp('caption', r.caption, 'maxlength="200"'));
  $('#addb').onclick = () => imgForm('Add banner', '/banners', bf, {}, homepage); $('#addi').onclick = () => imgForm('Add Instagram post', '/instagram', igf, {}, homepage);
  view.onclick = async (e) => { const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.eb) imgForm('Edit banner', '/banners', bf, b.items.find((x) => x.id === +d.eb), homepage); if (d.ei) imgForm('Edit Instagram post', '/instagram', igf, ig.items.find((x) => x.id === +d.ei), homepage);
    if (d.db && confirm('Delete this banner?')) { await A.del('/banners/' + d.db); homepage(); } if (d.di && confirm('Delete this post?')) { await A.del('/instagram/' + d.di); homepage(); } };
}

/* ---------- Testimonials ---------- */
async function testimonials() {
  const { items } = await A.get('/testimonials');
  view.innerHTML = `<h1>Testimonials</h1><div class="toolbar"><button class="btn sm" id="add">Add testimonial</button></div><div class="panel">${table([{ h: 'Customer', f: (t) => `<strong>${esc(t.customer_name)}</strong><br><small class="muted">${esc(t.location || '')}</small>` }, { h: 'Testimonial', f: (t) => `<div style="min-width:220px;max-width:460px">${esc(t.quote)}</div>` }, { h: 'Rating', f: (t) => stars(t.rating) }, { h: 'On homepage', f: (t) => yn(t.show_on_home) }, { h: '', f: (t) => `<button class="btn btn--ghost sm" data-e="${t.id}">Edit</button> <button class="btn danger sm" data-d="${t.id}">Delete</button>` }], items)}</div>`;
  const form = (t = { rating: 5, show_on_home: 1 }) => modal(t.id ? 'Edit testimonial' : 'Add testimonial', `<form id="tf"><div class="row2">${field('Customer name', inp('customer_name', t.customer_name, 'required maxlength="100"'))}${field('Location', inp('location', t.location, 'maxlength="100" placeholder="e.g. Pune"'))}</div>${field('Testimonial', `<textarea name="quote" required maxlength="600">${esc(t.quote || '')}</textarea>`)}<div class="row2">${field('Rating (1-5)', inp('rating', t.rating, 'type="number" min="1" max="5" required'))}${field('Display order', inp('sort_order', t.sort_order || 0, 'type="number" min="0"'))}</div>${chk('show_on_home', 'Show on homepage', t.show_on_home)}<div class="fmsg"></div><button class="btn">Save</button></form>`,
    (el, close) => bindForm($('#tf', el), async (fd) => { const b = fd2json(fd); b.show_on_home = !!b.show_on_home; t.id ? await A.put('/testimonials/' + t.id, b) : await A.post('/testimonials', b); toast('Saved'); testimonials(); }, close));
  $('#add').onclick = () => form();
  view.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.e) form(items.find((x) => x.id === +b.dataset.e)); if (b.dataset.d && confirm('Delete this testimonial?')) { await A.del('/testimonials/' + b.dataset.d); testimonials(); } };
}

/* ---------- Reports ---------- */
async function reports() {
  const from = view.dataset.from || '', to = view.dataset.to || ''; const d = await A.get(`/reports?from=${from}&to=${to}`); const tab = view.dataset.rt || 'daily';
  const rev = [{ h: 'Orders', r: 1, f: (r) => r.orders }, { h: 'Revenue', r: 1, f: (r) => inr(r.revenue) }];
  const tabs = { daily: [[{ h: 'Day', f: (r) => day(r.label) }, ...rev], d.daily], weekly: [[{ h: 'Week starting', f: (r) => day(r.label) }, ...rev], d.weekly], monthly: [[{ h: 'Month', f: (r) => esc(r.label) }, ...rev], d.monthly],
    products: [[{ h: 'Perfume', f: (r) => esc(r.label) }, { h: 'Units sold', r: 1, f: (r) => r.units }, { h: 'Revenue', r: 1, f: (r) => inr(r.revenue) }], d.products],
    orders: [[{ h: 'Order', f: (r) => esc(r.order_number) }, { h: 'Date', f: (r) => dt(r.created_at) }, { h: 'Customer', f: (r) => esc(r.customer_name) }, { h: 'Status', f: (r) => esc(r.status) }, { h: 'Subtotal', r: 1, f: (r) => inr(r.subtotal) }, { h: 'Discount', r: 1, f: (r) => inr(r.discount_amount) }, { h: 'Delivery', r: 1, f: (r) => inr(r.delivery_charge) }, { h: 'Total', r: 1, f: (r) => inr(r.total_amount) }], d.orders] };
  view.innerHTML = `<h1>Sales reports</h1><form class="toolbar" id="rf"><label>From <input class="input" type="date" id="rfrom" value="${d.from}"></label><label>To <input class="input" type="date" id="rto" value="${d.to}"></label><button class="btn sm">Apply</button><span class="grow"></span><button type="button" class="btn btn--ghost sm" id="csv">Download CSV</button></form>
  <div class="stats" style="grid-template-columns:repeat(2,1fr)"><div class="stat"><span>Total revenue</span><strong>${inr(d.total.revenue)}</strong></div><div class="stat"><span>Orders</span><strong>${d.total.orders}</strong></div></div>
  <div class="tabs sm">${[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['products', 'Product-wise'], ['orders', 'Order-wise']].map(([k, l]) => `<button data-t="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div><div class="panel">${table(...tabs[tab])}</div><p class="help">Counts paid orders that were not cancelled. Revenue includes delivery charges.</p>`;
  $('#rf').onsubmit = (e) => { e.preventDefault(); view.dataset.from = $('#rfrom').value; view.dataset.to = $('#rto').value; reports(); };
  $$('.tabs button', view).forEach((b) => b.onclick = () => { view.dataset.rt = b.dataset.t; reports(); });
  $('#csv').onclick = () => { const [cols, rows] = tabs[tab]; const strip = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&');
    const lines = [cols.map((c) => c.h), ...rows.map((r) => cols.map((c) => strip(c.f(r)).replace(/[₹,]/g, '')))].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines], { type: 'text/csv' })); a.download = `ishen-${tab}-${d.from}-to-${d.to}.csv`; a.click(); };
}

/* ---------- Messages ---------- */
async function messages() {
  const { messages: list } = await A.get('/messages');
  view.innerHTML = `<h1>Messages</h1><div class="panel">${list.length ? list.map((m) => `<div class="review" style="${m.is_read ? 'opacity:.65' : ''}"><strong>${esc(m.name)}</strong> · <a class="link-gold" href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.mobile ? ' · ' + esc(m.mobile) : ''} <small class="muted">${dt(m.created_at)}</small><p style="white-space:pre-line;margin:.5rem 0">${esc(m.message)}</p>${m.is_read ? '' : `<button class="btn btn--ghost sm" data-r="${m.id}">Mark as read</button>`}</div>`).join('') : '<p class="muted">No messages yet.</p>'}</div>`;
  view.onclick = async (e) => { const b = e.target.closest('[data-r]'); if (b) { await A.put(`/messages/${b.dataset.r}/read`, {}); messages(); } };
}

/* ---------- Settings ---------- */
async function settings() {
  const { settings: s } = await A.get('/settings'); const hook = location.origin + '/api/payments/webhook';
  view.innerHTML = `<h1>Settings</h1><form class="panel" id="sf"><h2>Website</h2><div class="row2">${field('Website name', inp('site_name', s.site_name, 'required'))}${field('Tagline', inp('tagline', s.tagline))}</div><div class="row2">${field('Contact email', inp('contact_email', s.contact_email, 'type="email" required'))}${field('Contact phone', inp('contact_phone', s.contact_phone))}</div>${field('Contact address', inp('contact_address', s.contact_address))}${field('Instagram username', inp('instagram_username', s.instagram_username, 'required'), 'Without the @.')}
    <h2 style="margin-top:1.5rem">Delivery charges</h2><div class="row2">${field('Maharashtra (₹)', inp('delivery_maharashtra', s.delivery_maharashtra, 'type="number" min="0" step="1" required'))}${field('Outside Maharashtra (₹)', inp('delivery_other', s.delivery_other, 'type="number" min="0" step="1" required'))}</div>
    <h2 style="margin-top:1.5rem">Razorpay</h2>${field('Key ID', inp('razorpay_key_id', s.razorpay_key_id, 'autocomplete="off" placeholder="rzp_test_... or rzp_live_..."'))}${field('Key Secret', inp('razorpay_key_secret', s.razorpay_key_secret, 'type="password" autocomplete="new-password"'), 'Stored on the server only and never shown in full again. Leave as is to keep the current secret.')}${field('Webhook secret', inp('razorpay_webhook_secret', s.razorpay_webhook_secret, 'type="password" autocomplete="new-password"'), `Optional but recommended. In the Razorpay dashboard add a webhook to <code>${esc(hook)}</code> for the events payment.captured and order.paid, and paste its secret here.`)}
    <div class="fmsg"></div><button class="btn">Save settings</button></form>
  <form class="panel" id="pf"><h2>Admin profile</h2><div class="row2">${field('Name', inp('name', me.name, 'required'))}${field('Email', inp('email', me.email, 'type="email" required'))}</div><div class="row2">${field('Current password', '<input type="password" name="currentPassword" autocomplete="current-password">', 'Only needed to change the password.')}${field('New password', '<input type="password" name="newPassword" autocomplete="new-password" minlength="10">', 'At least 10 characters.')}</div><div class="fmsg"></div><button class="btn">Update profile</button></form>`;
  bindForm($('#sf'), async (fd) => { await A.put('/settings', fd2json(fd)); toast('Settings saved'); });
  bindForm($('#pf'), async (fd) => { await A.put('/profile', fd2json(fd)); me = (await A.get('/me')).admin; $('#who').textContent = me.name; toast('Profile updated'); });
}

/* ---------- Router ---------- */
const PAGES = { dashboard, products, orders, customers, reviews, coupons, homepage, testimonials, reports, messages, settings };
async function route() {
  const key = (location.hash.slice(1) || 'dashboard'); const fn = PAGES[key] || dashboard;
  $$('#links a').forEach((a) => a.removeAttribute('aria-current')); const cur = $(`#links a[href="#${PAGES[key] ? key : 'dashboard'}"]`); if (cur) cur.setAttribute('aria-current', 'page');
  $('#side').classList.remove('open'); view.onclick = view.onchange = null; view.innerHTML = '<span class="spinner"></span>';
  try { await fn(); } catch (e) { if (e.status === 401) return location.replace('/admin/login.html'); view.innerHTML = errBox(e); }
}
(async () => {
  try { me = (await A.get('/me')).admin; } catch (e) { return location.replace('/admin/login.html'); }
  $('#links').innerHTML = ROUTES.map(([k, l]) => `<a href="#${k}">${l}</a>`).join(''); $('#who').textContent = me.name;
  $('#burger').onclick = () => { const o = $('#side').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); };
  $('#logout').onclick = async () => { await A.post('/logout', {}).catch(() => {}); location.href = '/admin/login.html'; };
  window.addEventListener('hashchange', route); route();
})();
