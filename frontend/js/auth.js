
(async () => {
  await window.layoutReady;

  const mode = document.body.dataset.page;
  const form = $('#auth-form');
  const msg = $('#msg');

  const params = new URLSearchParams(location.search);
  const nxt = params.get('next');
  const dest = nxt && /^\/(?!\/)/.test(nxt)
    ? nxt
    : '/account.html';

  if (await getUser()) {
    location.replace(dest);
    return;
  }

  const link = $('#alt-link');
  if (nxt) link.href += '?next=' + encodeURIComponent(nxt);

  // Google Sign-In
  const googleButton = document.getElementById('google-signin-button');

  if (googleButton) {
    const loadGoogleScript = () => new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) return resolve();

      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });

    try {
      await loadGoogleScript();

      google.accounts.id.initialize({
        client_id: '350012955929-bmuoikf4ar5drg1uogm9j32e5d572r2k.apps.googleusercontent.com',

        callback: async (response) => {
          googleButton.style.pointerEvents = 'none';

          try {
            await api.post('/auth/google', {
              credential: response.credential
            });

            sessionStorage.removeItem('ishen_cart_merged');
            location.href = dest;

          } catch (err) {
            msg.innerHTML =
              `<div class="msg error">${esc(err.message)}</div>`;
            googleButton.style.pointerEvents = '';
          }
        }
      });

      google.accounts.id.renderButton(googleButton, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        width: 300
      });

    } catch (error) {
      googleButton.innerHTML =
        '<p>Google Sign-In could not load. Please try again.</p>';
    }
  }

  // Login and Registration
  form.onsubmit = async (e) => {
    e.preventDefault();
    msg.innerHTML = '';

    const btn = $('button.btn', form);
    btn.disabled = true;

    const body = Object.fromEntries(new FormData(form));

    if (mode === 'register') {
      if (body.password !== body.confirm) {
        msg.innerHTML =
          '<div class="msg error">Passwords do not match</div>';
        btn.disabled = false;
        return;
      }

      if (!body.email?.trim()) {
        msg.innerHTML =
          '<div class="msg error">Email address is required</div>';
        btn.disabled = false;
        return;
      }

      if (!body.dob) {
        msg.innerHTML =
          '<div class="msg error">Please select your date of birth</div>';
        btn.disabled = false;
        return;
      }

      if (body.mobile && !/^[6-9]\d{9}$/.test(body.mobile.trim())) {
        msg.innerHTML =
          '<div class="msg error">Enter a valid 10-digit mobile number</div>';
        btn.disabled = false;
        return;
      }

      // Convert birthday offer consent to boolean
      body.birthdayOffers = $('#birthdayOffers').checked;
    }

    try {
      if (mode === 'login') {
        await api.post('/auth/login', body);

        sessionStorage.removeItem('ishen_cart_merged');
        location.href = dest;
        return;
      }

      delete body.confirm;

      const result = await api.post('/auth/register', body);

      if (!result.success) {
        throw new Error(result.message || 'Unable to start registration');
      }

      const email = body.email;

      form.innerHTML = `
        <h2>Email verification</h2>

        <p>We have sent a 6-digit verification code to:</p>
        <p><strong>${esc(email)}</strong></p>

        <div class="field">
          <label for="otp">Enter 6-digit OTP</label>
          <input
            id="otp"
            name="otp"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            pattern="[0-9]{6}"
            required
          >
        </div>

        <div id="otp-msg"></div>

        <button class="btn" type="submit" style="width:100%">
          Verify email
        </button>
      `;

      const otpForm = form;
      const otpMsg = $('#otp-msg');

      otpForm.onsubmit = async (event) => {
        event.preventDefault();

        otpMsg.innerHTML = '';

        const verifyBtn = $('button.btn', otpForm);
        const otp = $('#otp').value.trim();

        if (!/^\d{6}$/.test(otp)) {
          otpMsg.innerHTML =
            '<div class="msg error">Enter a valid 6-digit OTP</div>';
          return;
        }

        verifyBtn.disabled = true;

        try {
          await api.post('/auth/verify-otp', {
            email,
            otp
          });

          sessionStorage.removeItem('ishen_cart_merged');
          location.href = dest;

        } catch (err) {
          otpMsg.innerHTML =
            `<div class="msg error">${esc(err.message)}</div>`;
          verifyBtn.disabled = false;
        }
      };

      msg.innerHTML =
        '<div class="msg">OTP sent successfully. Please check your email.</div>';

    } catch (err) {
      msg.innerHTML =
        `<div class="msg error">${esc(err.message)}</div>`;
      btn.disabled = false;
    }
  };
})();
