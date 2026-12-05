(async () => {
  await window.layoutReady; const s = window.SITE;
  $('#contact-info').innerHTML = `${s.contact_address ? `<p>${esc(s.contact_address)}</p>` : ''}${s.contact_email ? `<p><a class="link-gold" href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></p>` : ''}${s.contact_phone ? `<p>${esc(s.contact_phone)}</p>` : ''}<p><a class="link-gold" href="https://www.instagram.com/${esc(s.instagram_username)}/" target="_blank" rel="noopener">@${esc(s.instagram_username)} on Instagram</a></p>`;
  const u = await getUser(); const f = $('#cf'); const fld = (n) => f.querySelector(`[name=${n}]`); if (u) { fld('name').value = u.name; fld('email').value = u.email; fld('mobile').value = u.mobile || ''; }
  f.onsubmit = async (e) => { e.preventDefault(); const b = $('button', f); b.disabled = true;
    try { await api.post('/contact', Object.fromEntries(new FormData(f))); $('#cm').innerHTML = '<div class="msg ok">Thank you. We have received your message and will reply by email soon.</div>'; fld('message').value = ''; }
    catch (x) { $('#cm').innerHTML = `<div class="msg error">${esc(x.message)}</div>`; } b.disabled = false; };
})();
