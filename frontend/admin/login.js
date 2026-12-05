const f = document.getElementById('f'), msg = document.getElementById('msg');
api.request('GET', '/me', undefined, '/api/admin').then(() => location.replace('/admin/')).catch(() => {});
f.onsubmit = async (e) => {
  e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; msg.innerHTML = '';
  try { await api.request('POST', '/login', { email: f.email.value, password: f.password.value }, '/api/admin'); location.href = '/admin/'; }
  catch (err) { msg.innerHTML = '<div class="msg error"></div>'; msg.firstChild.textContent = err.message; b.disabled = false; }
};
