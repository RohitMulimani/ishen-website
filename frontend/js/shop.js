(async () => {
  await window.layoutReady;
  const grid = $('#grid'); const form = $('#search-form'); const input = $('#search');
  const params = new URLSearchParams(location.search); input.value = params.get('search') || '';
  async function load() {
    grid.innerHTML = '<span class="spinner"></span>'; grid.style.display = 'block';
    try {
      const q = input.value.trim(); const { products } = await api.get('/products' + (q ? '?search=' + encodeURIComponent(q) : ''));
      $('#count').textContent = products.length ? `${products.length} perfume${products.length > 1 ? 's' : ''}` : '';
      if (!products.length) { grid.style.display = 'block'; grid.innerHTML = `<div class="empty"><h2>No perfumes found</h2><p class="muted">${q ? 'Try a different name, or clear the search.' : 'New fragrances are coming soon.'}</p>${q ? '<button class="btn btn--ghost" id="clear">Clear search</button>' : ''}</div>`; const c = $('#clear'); if (c) c.onclick = () => { input.value = ''; history.replaceState(null, '', '/shop.html'); load(); }; return; }
      grid.style.display = ''; grid.innerHTML = products.map(productCard).join('');
    } catch (e) { grid.style.display = 'block'; grid.innerHTML = `<div class="msg error">${esc(e.message)}</div>`; }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); const q = input.value.trim(); history.replaceState(null, '', q ? '/shop.html?search=' + encodeURIComponent(q) : '/shop.html'); load(); });
  load();
})();
