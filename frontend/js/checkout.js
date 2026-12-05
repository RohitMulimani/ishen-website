(async () => {
  await window.layoutReady;
  const user = await requireLogin(); if (!user) return;
  const root = $('#checkout'); const items = Cart.items();
  if (!items.length) { root.innerHTML = '<div class="empty"><h2>Your cart is empty</h2><a class="btn" href="/shop.html">Shop now</a></div>'; return; }
  let addresses = []; try { addresses = (await api.get('/account/addresses')).addresses; } catch (e) { /* none */ }
  const def = addresses.find((a) => a.is_default) || addresses[0];
  let state = (def && def.state) || localStorage.getItem('ishen_state') || 'Maharashtra'; let coupon = sessionStorage.getItem('ishen_coupon') || ''; let q;
  root.innerHTML = `<div class="cart-layout"><form id="co" class="form-card" novalidate><h2 style="font-size:1.7rem">Delivery details</h2>
    ${addresses.length ? `<div class="addr-pick" id="pick">${addresses.map((a) => `<label><input type="radio" name="addr" value="${a.id}" ${def && a.id === def.id ? 'checked' : ''}><span><strong>${esc(a.full_name)}</strong> · ${esc(a.mobile)}<br>${esc(a.address_line)}, ${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}</span></label>`).join('')}<label><input type="radio" name="addr" value="new"><span>Use a new address</span></label></div>` : ''}
    <div class="row2"><div class="field"><label for="f-name">Full name</label><input id="f-name" autocomplete="name" required></div><div class="field"><label for="f-mobile">Mobile number</label><input id="f-mobile" inputmode="numeric" autocomplete="tel-national" maxlength="14" required></div></div>
    <div class="field"><label for="f-email">Email address</label><input id="f-email" type="email" autocomplete="email" required></div>
    <div class="field"><label for="f-line">Complete address</label><textarea id="f-line" style="min-height:90px" autocomplete="street-address" required></textarea></div>
    <div class="row2"><div class="field"><label for="f-city">City</label><input id="f-city" autocomplete="address-level2" required></div><div class="field"><label for="f-pin">Pincode</label><input id="f-pin" inputmode="numeric" maxlength="6" autocomplete="postal-code" required></div></div>
    <div class="field"><label for="f-state">State</label><select id="f-state">${INDIAN_STATES.map((s) => `<option ${s === state ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <label style="display:flex;gap:.6rem;align-items:center;margin-bottom:1rem"><input type="checkbox" id="f-save" style="accent-color:#0f0e0d"> Save this address to my account</label>
    <div id="err"></div><button class="btn" id="pay" style="width:100%">Pay securely with Razorpay</button>
    <p class="muted center" style="font-size:.88rem;margin:.8rem auto 0">Online payment only. Your order is confirmed after the payment is verified.</p></form>
    <aside class="summary" id="sum"></aside></div>`;
  const f = (id) => $('#' + id);
  const fill = (a) => { f('f-name').value = a ? a.full_name : user.name; f('f-mobile').value = a ? a.mobile : (user.mobile || ''); f('f-email').value = user.email; f('f-line').value = a ? a.address_line : ''; f('f-city').value = a ? a.city : ''; f('f-pin').value = a ? a.pincode : ''; f('f-state').value = a ? a.state : state; state = f('f-state').value; };
  fill(def);
  if ($('#pick')) $('#pick').onchange = (e) => { const v = e.target.value; fill(v === 'new' ? null : addresses.find((a) => a.id === +v)); f('f-save').disabled = v !== 'new'; if (v !== 'new') f('f-save').checked = false; quote(); };
  f('f-state').onchange = () => { state = f('f-state').value; localStorage.setItem('ishen_state', state); quote(); };

  async function quote() {
    try { q = await api.post('/cart/quote', { items: Cart.items().map((i) => ({ productId: i.id, quantity: i.qty })), couponCode: coupon, state }); }
    catch (e) { $('#sum').innerHTML = `<div class="msg error">${esc(e.message)}</div>`; return; }
    if (q.couponError) { coupon = ''; sessionStorage.removeItem('ishen_coupon'); toast(q.couponError, 'error'); }
    $('#sum').innerHTML = `<h3>Your order</h3>${q.lines.map((l) => `<div class="sum-row"><span>${esc(l.name)} × ${l.quantity}</span><span>${inr(l.lineTotal)}</span></div>`).join('')}
      <div class="sum-row" style="border-top:1px solid var(--line);margin-top:.5rem;padding-top:.8rem"><span>Subtotal</span><span>${inr(q.subtotal)}</span></div>
      ${q.discount ? `<div class="sum-row disc"><span>Coupon ${esc(q.couponCode)}</span><span>− ${inr(q.discount)}</span></div>` : ''}
      <div class="sum-row"><span>Delivery (${esc(state)})</span><span>${inr(q.delivery)}</span></div><div class="sum-row total"><span>Final payable</span><span>${inr(q.total)}</span></div>
      <a class="link-gold" href="/cart.html" style="display:inline-block;margin-top:1rem">Edit cart or coupon</a>`;
    if (q.issues.length) $('#err').innerHTML = `<div class="msg error">${esc(q.issues[0].message)}. Please update your cart.</div>`; else if ($('#err .msg.error') && $('#err').dataset.stock) $('#err').innerHTML = '';
  }
  await quote();

  function loadRazorpay() {
    return new Promise((res, rej) => { if (window.Razorpay) return res(); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the payment window. Check your connection.')); document.head.append(s); });
  }
  $('#co').onsubmit = async (e) => {
    e.preventDefault(); const btn = $('#pay'); $('#err').innerHTML = '';
    if (q && q.issues.length) return $('#err').innerHTML = `<div class="msg error">${esc(q.issues[0].message)}. Please update your cart.</div>`;
    const address = { name: f('f-name').value, mobile: f('f-mobile').value, email: f('f-email').value, line: f('f-line').value, city: f('f-city').value, state: f('f-state').value, pincode: f('f-pin').value };
    btn.disabled = true; btn.textContent = 'Preparing payment…';
    let o, paid = false, lastError = null;
    try {
      await loadRazorpay();
      o = await api.post('/orders', { items: Cart.items().map((i) => ({ productId: i.id, quantity: i.qty })), couponCode: coupon, address, saveAddress: f('f-save').checked });
    } catch (err) { $('#err').innerHTML = `<div class="msg error">${esc(err.message)}</div>`; btn.disabled = false; btn.textContent = 'Pay securely with Razorpay'; return; }
    const reset = () => { btn.disabled = false; btn.textContent = 'Pay securely with Razorpay'; };
    const rzp = new Razorpay({
  key: o.keyId,
  amount: o.amount,
  currency: 'INR',
  name: window.SITE.site_name,
  description: 'Order ' + o.orderNumber,
  order_id: o.razorpayOrderId,
  prefill: o.prefill,
  
config: {
  
config: {
  display: {
    hide: [
      {
        method: 'upi',
        flows: ['collect']
      }
    ],
    blocks: {
      upi: {
        name: 'Pay via UPI',
        instruments: [
          { method: 'upi' }
        ]
      }
    },
    sequence: ['block.upi'],
    preferences: {
      show_default_blocks: true
    }
  }
}
},


  theme: { color: '#0f0e0d' },
      handler: async (resp) => {
        paid = true; btn.textContent = 'Confirming your payment…';
        try { await api.post('/payments/verify', resp); Cart.clear(); sessionStorage.removeItem('ishen_coupon'); location.href = `/order-details.html?id=${o.orderId}&placed=1`; }
        catch (err) { $('#err').innerHTML = `<div class="msg error">We received your payment but could not confirm it yet (${esc(err.message)}). Please check <a href="/orders.html">My orders</a> in a minute. Do not pay again.</div>`; }
      },
      modal: { ondismiss: async () => { if (paid) return; await api.post('/payments/fail', { razorpay_order_id: o.razorpayOrderId, cancelled: !lastError, reason: lastError || 'Payment cancelled by customer' }).catch(() => {}); $('#err').innerHTML = `<div class="msg error">${lastError ? 'Your payment failed. ' : 'Payment cancelled. '}Your cart is saved, so you can try again.</div>`; reset(); } },
    });
    rzp.on('payment.failed', (r) => { lastError = (r.error && r.error.description) || 'Payment failed'; });
    rzp.open();
  };
})();
