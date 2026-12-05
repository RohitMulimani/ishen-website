/* Shared storefront code: helpers, session, cart, header/footer. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: Number(n) % 1 ? 2 : 0 }).format(n);
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const stars = (n) => { const r = Math.round(n || 0); return `<span class="stars" aria-label="${n} out of 5">${'★'.repeat(r)}<span class="off">${'★'.repeat(5 - r)}</span></span>`; };

function toast(msg, type = 'ok') {
  let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast ' + (type === 'error' ? 'error' : ''); t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), 4200);
}
const imgTag = (src, alt) => src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : `<div class="ph" aria-hidden="true">ISHEN</div>`;

function stockLabel(stock) {
  if (stock < 1) return '<span class="stock out">Out of stock</span>';
  if (stock <= 5) return `<span class="stock low">Only ${stock} left</span>`;
  return '<span class="stock">In stock</span>';
}
function productCard(p) {
  return `<article class="card"><a class="card-img" href="/product.html?p=${encodeURIComponent(p.slug)}" aria-label="${esc(p.name)}">${imgTag(p.image, p.name)}${p.stock < 1 ? '<span class="badge badge--out">Sold out</span>' : ''}</a>
  <div class="card-body"><h3>${esc(p.name)}</h3>
  ${p.rating_count ? `<div class="rating-line">${stars(p.rating_avg)} <span>(${p.rating_count})</span></div>` : ''}
  <div class="price"><strong>${inr(p.price)}</strong>${p.mrp > p.price ? `<s>${inr(p.mrp)}</s><span class="off">${p.discount_percent}% off</span>` : ''}</div>
  ${stockLabel(p.stock)}
  <a class="btn btn--ghost" href="/product.html?p=${encodeURIComponent(p.slug)}">View details</a></div></article>`;
}

/* ---------- Session ---------- */
let _me;
async function getUser(force) {
  if (_me === undefined || force) { try { _me = (await api.get('/auth/me')).user; } catch (e) { _me = null; } }
  return _me;
}
async function requireLogin() {
  const u = await getUser();
  if (!u) { location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); return null; }
  return u;
}
async function logout() {
  await api.post('/auth/logout').catch(() => {});
  sessionStorage.removeItem('ishen_cart_merged');
  location.href = '/';
}

/* ---------- Cart (localStorage, mirrored to the server when logged in) ---------- */
const Cart = {
  key: 'ishen_cart_v1',
  items() { try { const a = JSON.parse(localStorage.getItem(this.key)) || []; return a.filter((i) => Number.isInteger(i.id) && i.qty > 0); } catch (e) { return []; } },
  save(items) {
    try { localStorage.setItem(this.key, JSON.stringify(items)); } catch (e) { /* storage blocked */ }
    this.updateBadge(); clearTimeout(this._t);
    this._t = setTimeout(() => { if (_me) api.put('/cart', { items: items.map((i) => ({ productId: i.id, quantity: i.qty })) }).catch(() => {}); }, 400);
  },
  count() { return this.items().reduce((a, i) => a + i.qty, 0); },
  add(id, qty = 1, max = 99) {
    const items = this.items(); const ex = items.find((i) => i.id === id);
    const next = Math.min((ex ? ex.qty : 0) + qty, max, 99);
    if (ex) ex.qty = next; else items.push({ id, qty: next });
    this.save(items); return next;
  },
  set(id, qty) { const items = this.items().filter((i) => i.id !== id || qty > 0).map((i) => (i.id === id ? { ...i, qty } : i)); this.save(items); },
  remove(id) { this.save(this.items().filter((i) => i.id !== id)); },
  clear() { this.save([]); },
  updateBadge() { $$('[data-cart-count]').forEach((el) => { const n = this.count(); el.textContent = n; el.dataset.n = n; }); },
  async mergeServer() {
    if (!_me || sessionStorage.getItem('ishen_cart_merged')) return;
    try {
      const { items: server } = await api.get('/cart'); const local = this.items();
      const map = new Map(); [...server.map((s) => ({ id: s.productId, qty: s.quantity })), ...local].forEach((i) => map.set(i.id, Math.max(map.get(i.id) || 0, i.qty)));
      localStorage.setItem(this.key, JSON.stringify([...map].map(([id, qty]) => ({ id, qty }))));
      sessionStorage.setItem('ishen_cart_merged', '1'); this.save(this.items());
    } catch (e) { /* offline: keep local */ }
  },
};

/* ---------- Layout ---------- */
const NAV = [['/', 'Home', 'home'], ['/shop.html', 'Shop', 'shop'], ['/about.html', 'About Us', 'about'], ['/contact.html', 'Contact Us', 'contact'], ['/account.html', 'My Account', 'account']];
async function renderLayout() {
  const page = document.body.dataset.page; let s = { site_name: 'ISHEN', tagline: 'Essence Beyond Elegance', instagram_username: 'house_of_ishen', contact_email: '', contact_phone: '', contact_address: '' };
  try { s = (await api.get('/settings')).settings; } catch (e) { /* defaults */ }
  window.SITE = s;
  const hdr = $('#site-header'); const ftr = $('#site-footer');
  const cart = `<a class="cart-link" href="/cart.html" aria-label="Cart">Cart <span class="cart-count" data-cart-count data-n="0">0</span></a>`;
  if (hdr) hdr.innerHTML = `<header class="site-header"><div class="container bar">
    <button class="menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="nav"><span></span></button>
    <a class="wordmark" href="/" aria-label="${esc(s.site_name)} home">${esc(s.site_name)}</a>
    <nav class="nav" id="nav" aria-label="Main">${NAV.map(([h, l, k]) => `<a href="${h}" ${page === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}${cart}</nav>
    <a class="mobile-cart cart-link" href="/cart.html" aria-label="Cart"><span class="cart-count" data-cart-count data-n="0">0</span></a></div></header>`;
  const btn = $('.menu-btn'); if (btn) btn.onclick = () => { const o = $('#nav').classList.toggle('open'); btn.setAttribute('aria-expanded', o); };
  const ig = s.instagram_username;
  if (ftr) ftr.innerHTML = `<footer class="site-footer"><div class="container"><div class="footer-grid">
    <div><a class="wordmark" href="/">${esc(s.site_name)}</a><p>${esc(s.tagline)}</p><a href="https://www.instagram.com/${esc(ig)}/" target="_blank" rel="noopener">Follow @${esc(ig)} on Instagram</a></div>
    <div><h4>Shop</h4><a href="/shop.html">All perfumes</a><a href="/cart.html">Cart</a><a href="/orders.html">My orders</a><a href="/account.html">My account</a></div>
    <div><h4>Help</h4><a href="/faq.html">FAQs</a><a href="/shipping-policy.html">Shipping policy</a><a href="/refund-policy.html">Return &amp; refund</a><a href="/cancellation-policy.html">Cancellation</a><a href="/contact.html">Contact us</a></div>
    <div><h4>Company</h4><a href="/about.html">About us</a><a href="/privacy-policy.html">Privacy policy</a><a href="/terms.html">Terms &amp; conditions</a>${s.contact_email ? `<a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a>` : ''}${s.contact_phone ? `<span>${esc(s.contact_phone)}</span>` : ''}</div>
    </div><div class="footer-bottom"><span>© ${new Date().getFullYear()} ${esc(s.site_name)}. All rights reserved.</span><span>Secure payments by Razorpay</span></div></div></footer>`;
  Cart.updateBadge();
  const u = await getUser(); await Cart.mergeServer(); Cart.updateBadge();
  return u;
}
// Created immediately so page scripts (which run before DOMContentLoaded) can await it.
window.layoutReady = new Promise((resolve) => {
  const go = () => renderLayout().then(resolve, (e) => { console.error(e); resolve(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
});
