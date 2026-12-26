
const jwt = require('jsonwebtoken');
const cfg = require('../config/env');
const { pool } = require('../config/db');
const { HttpError } = require('./errorHandler');

const CUSTOMER_COOKIE = 'ishen_token';
const ADMIN_COOKIE = 'ishen_admin';
const DAY = 24 * 60 * 60 * 1000;

const cookieOpts = (maxAge) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: cfg.isProd,
  maxAge,
  path: '/'
});

function issue(res, kind, id) {
  const admin = kind === 'admin';

  const token = jwt.sign(
    { id, role: kind },
    admin ? cfg.jwt.adminSecret : cfg.jwt.customerSecret,
    {
      expiresIn: admin
        ? cfg.jwt.adminExpires
        : cfg.jwt.customerExpires
    }
  );

  res.cookie(
    admin ? ADMIN_COOKIE : CUSTOMER_COOKIE,
    token,
    cookieOpts(
      admin
        ? 8 * 60 * 60 * 1000
        : 7 * DAY
    )
  );
}

function clear(res, kind) {
  res.clearCookie(
    kind === 'admin' ? ADMIN_COOKIE : CUSTOMER_COOKIE,
    { path: '/' }
  );
}

async function load(req, kind) {
  const admin = kind === 'admin';

  const token = req.cookies &&
    req.cookies[
      admin ? ADMIN_COOKIE : CUSTOMER_COOKIE
    ];

  if (!token) return null;

  try {
    const p = jwt.verify(
      token,
      admin
        ? cfg.jwt.adminSecret
        : cfg.jwt.customerSecret
    );

    if (p.role !== kind) return null;

    const [rows] = admin
      ? await pool.query(
          'SELECT id, name, email FROM admin_users WHERE id = ?',
          [p.id]
        )
      : await pool.query(
          `SELECT
             id,
             name,
             email,
             mobile,
             dob,
             birthday_offers_opt_in
           FROM customers
           WHERE id = ?
             AND is_active = 1`,
          [p.id]
        );

    return rows[0] || null;

  } catch (e) {
    return null;
  }
}

const requireCustomer = async (req, res, next) => {
  try {
    const u = await load(req, 'customer');

    if (!u) {
      throw new HttpError(
        401,
        'Please log in to continue'
      );
    }

    req.customer = u;
    next();

  } catch (e) {
    next(e);
  }
};

const optionalCustomer = async (req, res, next) => {
  try {
    req.customer = await load(req, 'customer');
    next();

  } catch (e) {
    next(e);
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    const u = await load(req, 'admin');

    if (!u) {
      throw new HttpError(
        401,
        'Admin login required'
      );
    }

    req.admin = u;
    next();

  } catch (e) {
    next(e);
  }
};

// CSRF protection
const originCheck = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.get('origin');

  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) {
        return next(
          new HttpError(403, 'Cross-site request blocked')
        );
      }

    } catch (e) {
      return next(
        new HttpError(403, 'Invalid origin')
      );
    }
  }

  next();
};

module.exports = {
  issue,
  clear,
  requireCustomer,
  optionalCustomer,
  requireAdmin,
  originCheck
};
