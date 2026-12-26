
const API_URL = 'https://api.resend.com/emails';

async function sendEmail({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey) {
    throw new Error('RESEND_API_KEY is missing');
  }

  if (!from) {
    throw new Error('EMAIL_FROM is missing');
  }

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
      html
    })
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      `Resend API error (${response.status}): ${
        result.message || JSON.stringify(result)
      }`
    );
  }

  return result;
}

// Email OTP
exports.sendOTP = async (email, otp) => {
  await sendEmail({
    to: email,
    subject: 'Your ISHEN verification code',

    text: `Your ISHEN verification code is ${otp}. It is valid for 10 minutes. Do not share this code with anyone.`,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:24px;color:#222">
        <h2 style="color:#b08d57">ISHEN</h2>
        <h3>Email Verification</h3>
        <p>Your verification code is:</p>
        <h1 style="letter-spacing:8px;color:#b08d57">${otp}</h1>
        <p>This code is valid for 10 minutes.</p>
        <p>Please do not share this code with anyone.</p>
      </div>
    `
  });
};

// Birthday Email with ₹100 OFF Coupon
exports.sendBirthdayEmail = async (email, name, couponCode) => {
  const safeName = String(name || 'ISHEN Customer')
    .replace(/[&<>"']/g, '');

  const safeCoupon = String(couponCode || '')
    .replace(/[^A-Z0-9_-]/gi, '');

  if (!safeCoupon) {
    throw new Error('Birthday coupon code is required');
  }

  await sendEmail({
    to: email,
    subject: 'A Special Birthday Gift from ISHEN! 🎂',

    text: `
Happy Birthday, ${safeName}!

ISHEN wishes you a beautiful birthday.

Here is a special gift for you!

Get ₹100 OFF on your birthday order.

Your exclusive coupon code: ${safeCoupon}

Minimum order value: ₹499.
This coupon is valid only today and can be used once
with your ISHEN account.

Scent beyond ordinary.

With love,
Team ISHEN
    `,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:550px;margin:auto;padding:30px;background:#faf9f6;color:#222;text-align:center">

        <h2 style="color:#b08d57;letter-spacing:4px">
          ISHEN
        </h2>

        <h1 style="color:#b08d57;font-size:30px">
          Happy Birthday! 🎂
        </h1>

        <h2 style="font-weight:400">
          Dear ${safeName},
        </h2>

        <p style="font-size:16px;line-height:1.7">
          Wishing you a beautiful birthday filled with happiness
          and unforgettable moments.
        </p>

        <div style="margin:30px 0;padding:25px;background:#171717;color:#fff">
          <h2 style="color:#d5b477">A Special Gift For You!</h2>

          <h1 style="font-size:36px;color:#d5b477">
            ₹100 OFF
          </h1>

          <p>Your exclusive birthday coupon</p>

          <div style="padding:15px;border:1px dashed #d5b477;font-size:22px;letter-spacing:2px;color:#d5b477;font-weight:bold">
            ${safeCoupon}
          </div>

          <p style="font-size:13px;color:#eee;margin-top:18px">
            Minimum order ₹499.<br>
            Valid only on your birthday. One-time use only.
          </p>
        </div>

        <p style="font-size:17px">
          Celebrate your special day with ISHEN.
        </p>

        <h2 style="color:#b08d57;font-style:italic">
          Scent beyond ordinary.
        </h2>

        <p style="margin-top:35px">
          With love,<br>
          <strong>Team ISHEN</strong>
        </p>

      </div>
    `
  });
};
