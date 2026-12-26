
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Email OTP
exports.sendOTP = async (email, otp) => {
  await transporter.sendMail({
    from: `"ISHEN" <${process.env.EMAIL_USER}>`,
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
    `,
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

  await transporter.sendMail({
    from: `"ISHEN" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'A Special Birthday Gift from ISHEN! 🎂',

    text: `
Happy Birthday, ${safeName}!

ISHEN wishes you a beautiful birthday.

Here is a special gift for you!

Get ₹100 OFF on your birthday order.

Your exclusive coupon code: ${safeCoupon}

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
    `,
  });
};