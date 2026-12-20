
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
