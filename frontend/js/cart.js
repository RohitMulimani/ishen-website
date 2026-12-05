(async () => {
  await window.layoutReady;
  const root = $('#cart'); let coupon = sessionStorage.getItem('ishen_coupon') || ''; let state = localStorage.getItem('ishen_state') || 'Maharashtra'; let couponMsg = '';
  async function render() {
    const items = Cart.items();
    if (!items.length) { root.innerHTML = '<div class="empty"><h2>Your cart is empty</h2><p class="muted">Find a fragrance you love and it will wait for you here.</p><a class="btn" href="/shop.html">Shop now</a></div>'; return; }
    let q;
    try { q = await api.post('/cart/quote', { items: items.map((i) => ({ productId: i.id, quantity: i.qty })), couponCode: coupon, state }); }
    catch (e) { root.innerHTML = `<div class="msg error">${esc(e.message)}</div>`; return; }
    // Drop unavailable products and clamp quantities to live stock.
    const live = new Map(q.lines.map((l) => [l.productId, l])); let changed = false;
    const fixed = items.filter((i) => live.has(i.id) && live.get(i.id).stock > 0).map((i) => { const l = live.get(i.id); if (i.qty > l.stock) { changed = true; return { ...i, qty: l.stock }; } return i; });
    if (fixed.length !== items.length || changed) { Cart.save(fixed); toast('Your cart was updated to match available stock', 'error'); return render(); }
    if (q.couponError) { couponMsg = q.couponError; coupon = ''; sessionStorage.removeItem('ishen_coupon'); }
    root.innerHTML = `<div class="cart-layout"><div id="lines">${q.lines.map((l) => `<div class="line" data-id="${l.productId}">
      <a class="line-img" href="/product.html?p=${encodeURIComponent(l.slug)}">${imgTag(l.image, l.name)}</a>
      <div><h3><a href="/product.html?p=${encodeURIComponent(l.slug)}">${esc(l.name)}</a></h3><div class="muted">50 ml · ${inr(l.price)} each</div>
        <div class="qty" style="margin-top:.6rem"><button data-act="dec" aria-label="Decrease quantity">−</button><input value="${l.quantity}" data-act="set" inputmode="numeric" aria-label="Quantity"><button data-act="inc" aria-label="Increase quantity">+</button></div>
        ${l.quantity >= l.stock ? `<div class="muted" style="font-size:.85rem;margin-top:.4rem">Maximum available quantity</div>` : ''}<br><button class="remove" data-act="rm">Remove</button></div>
      <strong>${inr(l.lineTotal)}</strong></div>`).join('')}</div>
      <aside class="summary"><h3>Order summary</h3>
      <div class="field"><label for="st">Deliver to (state)</label><select id="st">${INDIAN_STATES.map((s) => `<option ${s === state ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="coupon-row"><input class="input" id="cp" placeholder="Coupon code" value="${esc(q.couponCode || '')}" aria-label="Coupon code" ${q.couponCode ? 'readonly' : ''}><button class="btn btn--ghost" id="apply" style="padding:0 1.2rem">${q.couponCode ? 'Remove' : 'Apply'}</button></div>
      ${couponMsg ? `<div class="msg error">${esc(couponMsg)}</div>` : ''}${q.couponCode ? `<div class="msg ok">Coupon ${esc(q.couponCode)} applied</div>` : ''}
      <div class="sum-row"><span>Subtotal</span><span>${inr(q.subtotal)}</span></div>
      ${q.discount ? `<div class="sum-row disc"><span>Coupon discount</span><span>− ${inr(q.discount)}</span></div>` : ''}
      <div class="sum-row"><span>Delivery (${state === 'Maharashtra' ? 'Maharashtra' : 'outside Maharashtra'})</span><span>${inr(q.delivery)}</span></div>
      <div class="sum-row total"><span>Total payable</span><span>${inr(q.total)}</span></div>
      <a class="btn" href="/checkout.html" style="width:100%;margin-top:1rem">Proceed to checkout</a></aside></div>`;
    couponMsg = '';
    $('#st').onchange = (e) => { state = e.target.value; localStorage.setItem('ishen_state', state); render(); };
    $('#apply').onclick = () => { if (q.couponCode) { coupon = ''; sessionStorage.removeItem('ishen_coupon'); } else { coupon = $('#cp').value.trim().toUpperCase(); if (!coupon) return; sessionStorage.setItem('ishen_coupon', coupon); } render(); };
    $('#cp').onkeydown = (e) => { if (e.key === 'Enter') $('#apply').click(); };
    $('#lines').onclick = (e) => { const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return; const id = +b.closest('.line').dataset.id; const cur = Cart.items().find((i) => i.id === id).qty;
      if (b.dataset.act === 'rm') Cart.remove(id); else if (b.dataset.act === 'dec') Cart.set(id, cur - 1); else Cart.set(id, cur + 1); render(); };
    $('#lines').onchange = (e) => { if (e.target.dataset.act === 'set') { const id = +e.target.closest('.line').dataset.id; Cart.set(id, Math.max(0, parseInt(e.target.value, 10) || 1)); render(); } };
  }
  render();
})();
