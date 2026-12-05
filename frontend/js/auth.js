(async () => {
  await window.layoutReady;
  const mode = document.body.dataset.page; const form = $('#auth-form'); const msg = $('#msg');
  const params = new URLSearchParams(location.search); const nxt = params.get('next');
  const dest = nxt && /^\/(?!\/)/.test(nxt) ? nxt : '/account.html';
  if (await getUser()) { location.replace(dest); return; }
  const link = $('#alt-link'); if (nxt) link.href += '?next=' + encodeURIComponent(nxt);
  form.onsubmit = async (e) => {
    e.preventDefault(); msg.innerHTML = ''; const btn = $('button.btn', form); btn.disabled = true;
    const body = Object.fromEntries(new FormData(form));
    if (mode === 'register' && body.password !== body.confirm) { msg.innerHTML = '<div class="msg error">Passwords do not match</div>'; btn.disabled = false; return; }
    try { await api.post(mode === 'login' ? '/auth/login' : '/auth/register', body); sessionStorage.removeItem('ishen_cart_merged'); location.href = dest; }
    catch (err) { msg.innerHTML = `<div class="msg error">${esc(err.message)}</div>`; btn.disabled = false; }
  };
})();
