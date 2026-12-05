(async () => {
  await window.layoutReady;
  const hero = $('#hero'); let d;
  try { d = await api.get('/home'); } catch (e) { hero.innerHTML = '<div class="container hero-copy"><h1>ISHEN</h1><p>Please refresh the page.</p></div>'; return; }
  const s = d.settings;
  const safeLink = (l) => (l && /^(\/|https:\/\/)/.test(l) ? l : '/shop.html');
  const banners = d.banners.length ? d.banners : [{ image_url: null, heading: s.tagline, description: 'Perfumes in 50 ml bottles, delivered across India.', button_text: 'Shop Now', button_link: '/shop.html' }];
  
hero.innerHTML = banners.map((b, i) => `
  <div class="hero-slide ${i === 0 ? 'active' : ''}" aria-hidden="${i !== 0}">
    ${b.image_url ? `
  <picture>
    ${b.mobile_image_url ? `<source media="(max-width: 768px)" srcset="${esc(b.mobile_image_url)}">` : ''}
    <img src="${esc(b.image_url)}" alt="">
  </picture>
` : ''}
    <div class="container hero-copy">
      ${b.heading ? `<div class="hero-rule"></div>${i === 0
        ? `<h1>${esc(b.heading)}</h1>`
        : `<h2 class="h1">${esc(b.heading)}</h2>`}` : ''}
      ${b.description ? `<p>${esc(b.description)}</p>` : ''}
      ${b.button_text && b.button_link
        ? `<a class="btn" href="${esc(safeLink(b.button_link))}">${esc(b.button_text)}</a>`
        : ''}
    </div>
  </div>
`).join('')

    + (banners.length > 1 ? `<div class="hero-dots">${banners.map((_, i) => `<button aria-label="Show banner ${i + 1}" aria-current="${i === 0}"></button>`).join('')}</div>` : '');
  if (banners.length > 1) {
    const slides = $$('.hero-slide', hero); const dots = $$('.hero-dots button', hero); let i = 0, timer;
    const go = (n) => { i = n; slides.forEach((sl, k) => { sl.classList.toggle('active', k === i); sl.setAttribute('aria-hidden', k !== i); }); dots.forEach((b, k) => b.setAttribute('aria-current', k === i)); };
    dots.forEach((b, k) => b.addEventListener('click', () => { go(k); clearInterval(timer); }));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => go((i + 1) % slides.length), 6500);
  }

  const fill = (id, list) => { const sec = $(id); if (!list.length) { sec.classList.add('hidden'); return; } $('.grid', sec).innerHTML = list.map(productCard).join(''); };
  fill('#featured', d.featured); fill('#best', d.bestSellers);

  $('#why-grid').innerHTML = [
    ['Made for Every Occasion', 'From everyday wear to special evenings, find a fragrance for every moment.'],
    ['Elegant 50 ml Bottles', 'A convenient size that fits easily into your everyday routine.'],
    ['Something for Every Mood', 'A collection of different fragrance styles to explore.'],
    ['Delivered Across India', 'Get your favourite ISHEN fragrances delivered to your doorstep.'],
  ].map(([h, p]) => `<div><h3>${h}</h3><p>${p}</p></div>`).join('');

  const t = $('#testimonials');
  if (d.testimonials.length) $('.quotes', t).innerHTML = d.testimonials.slice(0, 3).map((q) => `<figure class="quote" style="margin:0">${stars(q.rating)}<blockquote>“${esc(q.quote)}”</blockquote><figcaption class="muted">${esc(q.customer_name)}${q.location ? ', ' + esc(q.location) : ''}</figcaption></figure>`).join('');
  else t.classList.add('hidden');

  const ig = $('#instagram'); const handle = esc(s.instagram_username);
  $('#ig-link').href = `https://www.instagram.com/${handle}/`; $('#ig-link').textContent = `Follow @${handle}`;
  if (d.instagram.length) $('.insta', ig).innerHTML = d.instagram.map((p) => `<a href="${esc(p.post_url)}" target="_blank" rel="noopener" aria-label="${esc(p.caption || 'View post on Instagram')}"><img src="${esc(p.image_url)}" alt="${esc(p.caption || 'ISHEN on Instagram')}" loading="lazy"></a>`).join('');
  else $('.insta', ig).remove();
})();
