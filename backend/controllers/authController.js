
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { pool } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const { issue, clear } = require('../middleware/auth');
const emailService = require('../services/emailService');
const v = require('../utils/validate');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const DUMMY = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO5dKVO0.ZpYIJ0u4aJ0RZJ3bQXJYk1yW';

function validateDOB(value) {
  const dob = String(value || '').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    throw new HttpError(400, 'Please enter a valid date of birth');
  }

  const date = new Date(`${dob}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dob
  ) {
    throw new HttpError(400, 'Please enter a valid date of birth');
  }

  const today = new Date().toISOString().slice(0, 10);

  if (dob > today) {
    throw new HttpError(400, 'Date of birth cannot be in the future');
  }

  return dob;
}

function validateOptionalMobile(value) {
  const mobile = String(value || '').trim();

  if (!mobile) return null;

  if (!/^[6-9]\d{9}$/.test(mobile)) {
    throw new HttpError(400, 'Please enter a valid 10-digit mobile number');
  }

  return mobile;
}

// Customer Registration
exports.register = asyncHandler(async (req, res) => {
  const name = v.str(req.body.name, 'Name', {
    min: 2,
    max: 100
  });

  const email = v.email(req.body.email);
  const mobile = validateOptionalMobile(req.body.mobile);
  const dob = validateDOB(req.body.dob);
  const password = v.password(req.body.password);

  const birthdayOffersOptIn =
    req.body.birthdayOffers === true ||
    req.body.birthdayOffers === 'true' ||
    req.body.birthdayOffers === '1' ||
    req.body.birthdayOffers === 'on'
      ? 1
      : 0;

  const [existing] = await pool.query(
    'SELECT id FROM customers WHERE email = ?',
    [email]
  );

  if (existing.length) {
    throw new HttpError(
      409,
      'An account with this email already exists'
    );
  }

  const otp = crypto.randomInt(100000, 1000000).toString();

  const passwordHash = await bcrypt.hash(password, 12);
  const otpHash = await bcrypt.hash(otp, 10);

  await pool.query(
    `INSERT INTO pending_customer_registrations
     (
       name,
       email,
       mobile,
       dob,
       birthday_offers_opt_in,
       password_hash,
       otp_hash,
       expires_at,
       attempts
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE), 0)

     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       mobile = VALUES(mobile),
       dob = VALUES(dob),
       birthday_offers_opt_in = VALUES(birthday_offers_opt_in),
       password_hash = VALUES(password_hash),
       otp_hash = VALUES(otp_hash),
       expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE),
       attempts = 0`,
    [
      name,
      email,
      mobile,
      dob,
      birthdayOffersOptIn,
      passwordHash,
      otpHash
    ]
  );

  try {
    await emailService.sendOTP(email, otp);
  } catch (error) {
    console.error('Registration OTP email failed:', error.message);

    await pool.query(
      'DELETE FROM pending_customer_registrations WHERE email = ?',
      [email]
    );

    throw new HttpError(
      500,
      'Unable to send verification email. Please try again.'
    );
  }

  res.status(200).json({
    success: true,
    message: 'OTP sent to your email. Please verify within 10 minutes.',
    email
  });
});

// Verify Email OTP
exports.verifyOTP = asyncHandler(async (req, res) => {
  const email = v.email(req.body.email);
  const otp = String(req.body.otp || '').trim();

  if (!/^\d{6}$/.test(otp)) {
    throw new HttpError(400, 'Please enter a valid 6-digit OTP');
  }

  const [[pending]] = await pool.query(
    `SELECT *
     FROM pending_customer_registrations
     WHERE email = ?
       AND expires_at > UTC_TIMESTAMP()`,
    [email]
  );

  if (!pending) {
    throw new HttpError(
      400,
      'OTP expired or registration not found. Please register again.'
    );
  }

  if (pending.attempts >= 5) {
    throw new HttpError(
      429,
      'Too many incorrect attempts. Please register again.'
    );
  }

  const valid = await bcrypt.compare(otp, pending.otp_hash);

  if (!valid) {
    await pool.query(
      `UPDATE pending_customer_registrations
       SET attempts = attempts + 1
       WHERE email = ?`,
      [email]
    );

    throw new HttpError(400, 'Incorrect OTP');
  }

  const [result] = await pool.query(
    `INSERT INTO customers
     (
       name,
       email,
       mobile,
       dob,
       birthday_offers_opt_in,
       password_hash
     )
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      pending.name,
      pending.email,
      pending.mobile,
      pending.dob,
      pending.birthday_offers_opt_in,
      pending.password_hash
    ]
  );

  await pool.query(
    'DELETE FROM pending_customer_registrations WHERE email = ?',
    [email]
  );

  issue(res, 'customer', result.insertId);

  res.status(201).json({
    success: true,
    message: 'Email verified and account created successfully',
    user: {
      id: result.insertId,
      name: pending.name,
      email: pending.email,
      mobile: pending.mobile,
      dob: pending.dob,
      birthday_offers_opt_in: pending.birthday_offers_opt_in
    }
  });
});

// Google Sign-In / Sign-Up
exports.googleLogin = asyncHandler(async (req, res) => {
  const credential = String(req.body.credential || '');

  if (!credential) {
    throw new HttpError(400, 'Google credential is missing');
  }

  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new HttpError(500, 'Google login is not configured');
  }

  let ticket;

  try {
    ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });
  } catch (error) {
    console.error(
      'Google ID token verification failed:',
      error.message
    );

    throw new HttpError(
      401,
      'Google authentication failed. Please try again.'
    );
  }

  const payload = ticket.getPayload();

  if (!payload || !payload.email || payload.email_verified !== true) {
    throw new HttpError(
      401,
      'Please use a verified Google email address'
    );
  }

  const email = v.email(payload.email);

  const name = v.str(
    payload.name || payload.given_name || 'ISHEN Customer',
    'Name',
    {
      min: 2,
      max: 100
    }
  );

  let [[user]] = await pool.query(
    'SELECT * FROM customers WHERE email = ?',
    [email]
  );

  if (user) {
    if (!user.is_active) {
      throw new HttpError(
        403,
        'This account is currently inactive'
      );
    }
  } else {
    const [result] = await pool.query(
      `INSERT INTO customers
       (
         name,
         email,
         mobile,
         dob,
         birthday_offers_opt_in,
         password_hash
       )
       VALUES (?, ?, NULL, NULL, 0, NULL)`,
      [name, email]
    );

    const [[createdUser]] = await pool.query(
      'SELECT * FROM customers WHERE id = ?',
      [result.insertId]
    );

    user = createdUser;
  }

  issue(res, 'customer', user.id);

  res.json({
    success: true,
    message: 'Google login successful',
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      dob: user.dob,
      birthday_offers_opt_in: user.birthday_offers_opt_in
    }
  });
});

// Normal Customer Login
exports.login = asyncHandler(async (req, res) => {
  const email = v.email(req.body.email);

  const [[u]] = await pool.query(
    'SELECT * FROM customers WHERE email = ?',
    [email]
  );

  const passwordHash = u?.password_hash || DUMMY;

  const ok = await bcrypt.compare(
    String(req.body.password || ''),
    passwordHash
  );

  if (!u || !u.password_hash || !ok || !u.is_active) {
    throw new HttpError(
      401,
      'Incorrect email or password'
    );
  }

  issue(res, 'customer', u.id);

  res.json({
    success: true,
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      dob: u.dob,
      birthday_offers_opt_in: u.birthday_offers_opt_in
    }
  });
});

// Logout
exports.logout = (req, res) => {
  clear(res, 'customer');
  res.json({ success: true });
};

// Current Customer
exports.me = (req, res) => {
  res.json({
    success: true,
    user: req.customer || null
  });
};
