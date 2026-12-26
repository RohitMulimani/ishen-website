(async () => {
  await window.layoutReady;
  const user = await requireLogin(); if (!user) return;
  const panel = $('#panel'); const tabs = $$('.tabs button'); let addrs = [];
  const err = (e) => `<div class="msg error">${esc(e.message)}</div>`;
  const views = {
    
async profile() {
  const { user: u } = await api.get('/account');

  const dob = u.dob
    ? String(u.dob).slice(0, 10)
    : '';

  const profileIncomplete = !dob;

  panel.innerHTML = `
    <form class="form-card medium" style="margin:0" id="pf">

      <h2 style="font-size:1.6rem">Personal information</h2>

      ${
        profileIncomplete
          ? `<div class="msg" style="margin-bottom:1rem">
               Please complete your profile by adding your date of birth.
               This helps us send you birthday wishes and offers.
             </div>`
          : ''
      }

      <div class="field">
        <label for="n">Full name</label>
        <input
          id="n"
          value="${esc(u.name || '')}"
          required
        >
      </div>

      <div class="field">
        <label for="e">Email</label>
        <input
          id="e"
          type="email"
          value="${esc(u.email || '')}"
          required
        >
      </div>

      <div class="field">
        <label for="m">Mobile number (Optional)</label>
        <input
          id="m"
          type="tel"
          inputmode="numeric"
          maxlength="10"
          placeholder="Enter 10-digit mobile number"
          value="${esc(u.mobile || '')}"
        >
      </div>

      <div class="field">
        <label for="dob">Date of birth</label>
        <input
  id="dob"
  type="date"
  value="${esc(dob)}"
  max="${new Date().toISOString().slice(0, 10)}"
  ${dob ? 'disabled' : 'required'}
>
${dob ? `
  <small class="muted">
    Date of birth is locked and cannot be changed.
    Contact ISHEN support if correction is required.
  </small>
` : `
  <small class="muted">
    Please enter carefully. Your date of birth cannot be changed after saving.
  </small>
`}
      </div>

      <div class="field">
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer">

          <input
  id="birthdayOffers"
  type="checkbox"
  style="appearance:auto !important; width:16px !important; height:16px !important; min-width:16px !important; max-width:16px !important; padding:0 !important; margin:4px 0 0 !important; flex:0 0 16px !important; accent-color:#b08d57;"
            ${Number(u.birthday_offers_opt_in) === 1 ? 'checked' : ''}
          >

          <span>
            I would like to receive birthday wishes and special offers
            from ISHEN via email.
          </span>

        </label>
      </div>

      <div id="pm"></div>

      <button class="btn" type="submit">
        Save changes
      </button>

    </form>
  `;

  $('#pf').onsubmit = async (e) => {
    e.preventDefault();

    const saveBtn = $('button.btn', e.target);
    saveBtn.disabled = true;

    try {
      await api.put('/account', {
        name: $('#n').value.trim(),
        email: $('#e').value.trim(),
        mobile: $('#m').value.trim(),
        dob: $('#dob').value,
        birthdayOffers: $('#birthdayOffers').checked
      });

      $('#pm').innerHTML =
        '<div class="msg ok">Profile updated successfully!</div>';

    } catch (x) {
      $('#pm').innerHTML = err(x);

    } finally {
      saveBtn.disabled = false;
    }
  };
},

    async addresses() {
      addrs = (await api.get('/account/addresses')).addresses;
      panel.innerHTML = `<div class="medium" style="margin:0"><div class="section-head"><h2 style="font-size:1.6rem;margin:0">Saved addresses</h2><button class="btn btn--ghost" id="new">Add address</button></div><div id="af"></div>
      ${addrs.length ? addrs.map((a) => `<div class="addr-card"><div><strong>${esc(a.full_name)}</strong> ${a.is_default ? '<span class="status">Default</span>' : ''}<br>${esc(a.address_line)}, ${esc(a.city)}<br>${esc(a.state)} ${esc(a.pincode)} · ${esc(a.mobile)}</div><div><button class="link-gold" data-edit="${a.id}" style="background:none;border-width:0 0 1px">Edit</button> <button class="link-gold" data-del="${a.id}" style="background:none;border-width:0 0 1px;margin-left:.75rem">Delete</button></div></div>`).join('') : '<p class="muted">No saved addresses yet.</p>'}</div>`;
      const form = (a = {}) => { $('#af').innerHTML = `<form class="form-card" style="margin-bottom:1rem" id="adf"><div class="row2"><div class="field"><label>Full name</label><input name="full_name" value="${esc(a.full_name || user.name)}" required></div><div class="field"><label>Mobile</label><input name="mobile" value="${esc(a.mobile || '')}" required></div></div>
        <div class="field"><label>Address</label><textarea name="address_line" style="min-height:80px" required>${esc(a.address_line || '')}</textarea></div><div class="row2"><div class="field"><label>City</label><input name="city" value="${esc(a.city || '')}" required></div><div class="field"><label>Pincode</label><input name="pincode" maxlength="6" value="${esc(a.pincode || '')}" required></div></div>
        <div class="field"><label>State</label><select name="state">${INDIAN_STATES.map((s) => `<option ${s === (a.state || 'Maharashtra') ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <label style="display:flex;gap:.6rem;margin-bottom:1rem"><input type="checkbox" name="is_default" ${a.is_default ? 'checked' : ''}> Make default</label><div id="am"></div><button class="btn">Save address</button> <button type="button" class="btn btn--ghost" id="cx">Cancel</button></form>`;
        $('#cx').onclick = () => $('#af').innerHTML = '';
        $('#adf').onsubmit = async (e) => { e.preventDefault(); const b = Object.fromEntries(new FormData(e.target)); b.is_default = !!b.is_default; try { a.id ? await api.put('/account/addresses/' + a.id, b) : await api.post('/account/addresses', b); views.addresses(); } catch (x) { $('#am').innerHTML = err(x); } }; };
      $('#new').onclick = () => form();
      panel.onclick = async (e) => { const ed = e.target.dataset.edit, dl = e.target.dataset.del; if (ed) form(addrs.find((a) => a.id === +ed)); if (dl && confirm('Delete this address?')) { await api.del('/account/addresses/' + dl); views.addresses(); } };
    },
    async reviews() {
      const { reviews } = await api.get('/account/reviews');
      panel.innerHTML = `<div class="medium" style="margin:0"><h2 style="font-size:1.6rem">My reviews</h2>${reviews.length ? reviews.map((r) => `<div class="review">${stars(r.rating)} <a href="/product.html?p=${encodeURIComponent(r.slug)}"><strong>${esc(r.product_name)}</strong></a> <span class="status">${r.status === 'approved' ? 'Published' : r.status === 'pending' ? 'Awaiting approval' : 'Not published'}</span><p style="margin:.5rem 0">${esc(r.comment)}</p><small class="muted">${fmtDate(r.created_at)}</small></div>`).join('') : '<p class="muted">You have not written any reviews yet. After your order arrives, you can review it from the order page.</p>'}</div>`;
    },
    async password() {
      panel.innerHTML = `<form class="form-card narrow" style="margin:0" id="pw"><h2 style="font-size:1.6rem">Change password</h2><div class="field"><label>Current password</label><input type="password" id="cp" autocomplete="current-password" required></div><div class="field"><label>New password</label><input type="password" id="np" autocomplete="new-password" minlength="8" required></div><div id="pm"></div><button class="btn">Update password</button></form>`;
      $('#pw').onsubmit = async (e) => { e.preventDefault(); try { await api.put('/account/password', { currentPassword: $('#cp').value, newPassword: $('#np').value }); $('#pm').innerHTML = '<div class="msg ok">Password updated</div>'; e.target.reset(); } catch (x) { $('#pm').innerHTML = err(x); } };
    },
  };
  const show = async (k) => { tabs.forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === k)); panel.onclick = null; panel.innerHTML = '<span class="spinner"></span>'; try { await views[k](); } catch (e) { panel.innerHTML = err(e); } };
  tabs.forEach((t) => t.onclick = () => show(t.dataset.tab));
  $('#logout').onclick = logout; $('#hello').textContent = `Hello, ${user.name.split(' ')[0]}`;
  show('profile');
})();
