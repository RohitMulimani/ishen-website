(async () => {
  await window.layoutReady;
  const root = $('#pdp'); const slug = new URLSearchParams(location.search).get('p');
  if (!slug) { root.innerHTML = '<div class="empty"><h2>Product not found</h2><a class="btn" href="/shop.html">Back to shop</a></div>'; return; }
  let d;
  try { d = await api.get('/products/' + encodeURIComponent(slug)); } catch (e) { root.innerHTML = `<div class="empty"><h2>Product not found</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="/shop.html">Back to shop</a></div>`; return; }
  const p = d.product; document.title = `${p.name} – ${window.SITE.site_name}`;
  const imgs = d.images.length ? d.images.map((i) => i.image_url) : [null];
  const out = p.stock < 1; const max = Math.min(p.stock, 10);
  root.innerHTML = `<div class="pdp"><div><div class="gallery-main" id="main-img">${imgTag(imgs[0], p.name).replace('loading="lazy"', '')}</div>
    ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<button data-i="${i}" aria-label="Image ${i + 1}" aria-current="${i === 0}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}</div>
    <div><h1>${esc(p.name)}</h1>
    ${p.rating_count ? `<div class="rating-line">${stars(p.rating_avg)} <a href="#reviews">${p.rating_avg} · ${p.rating_count} review${p.rating_count > 1 ? 's' : ''}</a></div>` : '<div class="rating-line muted">No reviews yet</div>'}
    <div class="price" style="margin:1rem 0"><strong>${inr(p.price)}</strong>${p.mrp > p.price ? `<s>${inr(p.mrp)}</s><span class="off">${p.discount_percent}% off</span>` : ''}</div>
    <p class="muted" style="margin:0 0 1rem">MRP inclusive of all taxes. Delivery charges are added at checkout.</p>
    <div style="margin-bottom:1rem"><span class="size-chip">50 ml</span></div>
    <p>${stockLabel(p.stock)}</p>
    ${p.description ? `<p style="white-space:pre-line">${esc(p.description)}</p>` : ''}
    ${out ? '<p class="msg error">This perfume is currently out of stock.</p>' : `<div class="qty" aria-label="Quantity"><button type="button" id="minus" aria-label="Decrease">−</button><input id="qty" value="1" inputmode="numeric" aria-label="Quantity"><button type="button" id="plus" aria-label="Increase">+</button></div>
    <div class="actions"><button class="btn btn--ghost" id="add">Add to cart</button><button class="btn" id="buy">Buy now</button></div>`}
    </div></div>
    <section id="reviews" class="section--tight" style="margin-top:3rem"><h2>Customer reviews</h2><div id="review-form"></div>
    ${d.reviews.length ? d.reviews.map((r) => `<div class="review">${stars(r.rating)} <span class="vp">✓ Verified purchase</span><p style="margin:.5rem 0">${esc(r.comment)}</p><small class="muted">${esc(r.customer_name)} · ${fmtDate(r.created_at)}</small></div>`).join('') : '<p class="muted">Be the first to review this perfume after you buy it.</p>'}</section>
    ${d.related.length ? `<section class="section--tight" style="margin-top:3rem"><h2>You may also like</h2><div class="grid">${d.related.map(productCard).join('')}</div></section>` : ''}`;

  $$('.thumbs button', root).forEach((b) => b.addEventListener('click', () => { $('#main-img').innerHTML = imgTag(imgs[b.dataset.i], p.name); $$('.thumbs button', root).forEach((x) => x.setAttribute('aria-current', x === b)); }));
  if (!out) {
    const q = $('#qty'); const clamp = () => { q.value = Math.max(1, Math.min(max, parseInt(q.value, 10) || 1)); return +q.value; };
    $('#minus').onclick = () => { q.value = +q.value - 1; clamp(); }; $('#plus').onclick = () => { q.value = +q.value + 1; clamp(); }; q.onchange = clamp;
    const add = () => { const before = Cart.items().find((i) => i.id === p.id); const n = Cart.add(p.id, clamp(), p.stock); if (before && before.qty >= p.stock) toast(`Only ${p.stock} available`, 'error'); return n; };
    $('#add').onclick = () => { add(); toast('Added to your cart'); };
    $('#buy').onclick = () => { add(); location.href = '/checkout.html'; };
  }
  // Review form: only shown to logged-in customers who bought this product.
  const u = await getUser(); const box = $('#review-form');
  if (u) {
    try {
      const { orderItemId } = await api.get('/reviews/eligibility/' + p.id);
      if (orderItemId) {
        box.innerHTML = `<form class="form-card" style="margin-bottom:1.5rem" id="rf"><h3>Write a review</h3><div class="star-input" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
        <div class="field" style="margin-top:1rem"><label for="rc">Your review</label><textarea id="rc" maxlength="1000" required></textarea></div><div id="rmsg"></div><button class="btn">Submit review</button></form>`;
        let rating = 0; const sb = $$('.star-input button', box);
        sb.forEach((b) => b.onclick = () => { rating = +b.dataset.n; sb.forEach((x) => x.classList.toggle('on', +x.dataset.n <= rating)); });
        $('#rf').onsubmit = async (e) => { e.preventDefault(); if (!rating) return $('#rmsg').innerHTML = '<div class="msg error">Please choose a star rating</div>';
          try { const r = await api.post('/reviews', { orderItemId, rating, comment: $('#rc').value }); box.innerHTML = `<div class="msg ok">${esc(r.message)}</div>`; } catch (err) { $('#rmsg').innerHTML = `<div class="msg error">${esc(err.message)}</div>`; } };
      }
    } catch (e) { /* ignore */ }
  }
})();
