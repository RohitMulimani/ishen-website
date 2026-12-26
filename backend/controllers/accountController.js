const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const pricing = require('../services/pricing');
const { PAID_STATUSES } = require('../services/orderService');
const v = require('../utils/validate');


exports.getProfile = asyncHandler(async (req, res) => {
  const [[u]] = await pool.query(
    `SELECT
       id,
       name,
       email,
       mobile,
       dob,
       birthday_offers_opt_in,
       created_at
     FROM customers
     WHERE id = ?`,
    [req.customer.id]
  );

  res.json({
    success: true,
    user: u
  });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const name = v.str(req.body.name, 'Name', {
    min: 2,
    max: 100
  });

  const email = v.email(req.body.email);

  const mobileInput = String(req.body.mobile || '').trim();

  let mobile = null;

  if (mobileInput) {
    if (!/^[6-9]\d{9}$/.test(mobileInput)) {
      throw new HttpError(
        400,
        'Please enter a valid 10-digit mobile number'
      );
    }

    mobile = mobileInput;
  }

  const dobInput = req.body.dob;

  let dob = null;

  if (dobInput) {
    const dobString = String(dobInput).trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dobString)) {
      throw new HttpError(400, 'Please enter a valid date of birth');
    }

    const date = new Date(`${dobString}T00:00:00.000Z`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== dobString
    ) {
      throw new HttpError(400, 'Please enter a valid date of birth');
    }

    if (dobString > new Date().toISOString().slice(0, 10)) {
      throw new HttpError(400, 'Date of birth cannot be in the future');
    }

    dob = dobString;
  }

  const [dup] = await pool.query(
    `SELECT id
     FROM customers
     WHERE email = ? AND id <> ?`,
    [email, req.customer.id]
  );

  if (dup.length) {
    throw new HttpError(
      409,
      'That email is already used by another account'
    );
  }

  const [[existing]] = await pool.query(
    `SELECT dob, birthday_offers_opt_in
     FROM customers
     WHERE id = ?`,
    [req.customer.id]
  );

  if (!existing) {
    throw new HttpError(404, 'Customer account not found');
  }

if (existing.dob && dob && dob !== String(existing.dob).slice(0, 10)) {
  throw new HttpError(
    403,
    'Date of birth cannot be changed once saved. Please contact ISHEN support.'
  );
}

const finalDob = existing.dob || dob;

if (!finalDob) {
  throw new HttpError(
    400,
    'Please enter your date of birth'
  );
}
  let birthdayOffersOptIn = existing.birthday_offers_opt_in;

  if (Object.prototype.hasOwnProperty.call(
    req.body,
    'birthdayOffers'
  )) {
    birthdayOffersOptIn =
      req.body.birthdayOffers === true ||
      req.body.birthdayOffers === 'true' ||
      req.body.birthdayOffers === '1' ||
      req.body.birthdayOffers === 'on'
        ? 1
        : 0;
  }

  await pool.query(
    `UPDATE customers
     SET
       name = ?,
       email = ?,
       mobile = ?,
       dob = ?,
       birthday_offers_opt_in = ?
     WHERE id = ?`,
    [
      name,
      email,
      mobile,
      finalDob,
      birthdayOffersOptIn,
      req.customer.id
    ]
  );

  res.json({
    success: true,
    message: 'Profile updated successfully'
  });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const [[u]] = await pool.query('SELECT password_hash FROM customers WHERE id = ?', [req.customer.id]);
  if (!(await bcrypt.compare(String(req.body.currentPassword || ''), u.password_hash))) throw new HttpError(400, 'Current password is incorrect');
  const hash = await bcrypt.hash(v.password(req.body.newPassword), 12);
  await pool.query('UPDATE customers SET password_hash = ? WHERE id = ?', [hash, req.customer.id]);
  res.json({ success: true });
});

const addrFields = (b) => ({
  label: v.str(b.label || 'Home', 'Label', { max: 50 }), full_name: v.str(b.full_name, 'Name', { min: 2, max: 100 }), mobile: v.mobile(b.mobile),
  address_line: v.str(b.address_line, 'Address', { min: 6, max: 300 }), city: v.str(b.city, 'City', { max: 100 }),
  state: v.oneOf(b.state, pricing.INDIAN_STATES, 'state'), pincode: v.pincode(b.pincode),
});
exports.listAddresses = asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC', [req.customer.id]);
  res.json({ success: true, addresses: rows });
});
exports.saveAddress = asyncHandler(async (req, res) => {
  const f = addrFields(req.body); const id = Number(req.params.id) || 0; const makeDefault = v.bool(req.body.is_default);
  await withTransaction(async (conn) => {
    let addrId = id;
    if (id) {
      const [r] = await conn.query('UPDATE customer_addresses SET ? WHERE id = ? AND customer_id = ?', [f, id, req.customer.id]);
      if (!r.affectedRows) throw new HttpError(404, 'Address not found');
    } else {
      const [[c]] = await conn.query('SELECT COUNT(*) n FROM customer_addresses WHERE customer_id = ?', [req.customer.id]);
      if (c.n >= 10) throw new HttpError(400, 'You can save up to 10 addresses');
      const [r] = await conn.query('INSERT INTO customer_addresses SET ?', [{ ...f, customer_id: req.customer.id, is_default: c.n === 0 ? 1 : 0 }]);
      addrId = r.insertId;
    }
    if (makeDefault) {
      await conn.query('UPDATE customer_addresses SET is_default = (id = ?) WHERE customer_id = ?', [addrId, req.customer.id]);
    }
  });
  res.json({ success: true });
});
exports.deleteAddress = asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?', [Number(req.params.id) || 0, req.customer.id]);
  res.json({ success: true });
});
exports.myReviews = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.id, r.rating, r.comment, r.status, r.created_at, p.name AS product_name, p.slug FROM product_reviews r JOIN products p ON p.id = r.product_id
     WHERE r.customer_id = ? ORDER BY r.created_at DESC`, [req.customer.id]);
  res.json({ success: true, reviews: rows });
});

// ---- Reviews (verified purchasers only) ----
exports.eligibility = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.customer_id = ? AND oi.product_id = ? AND o.status IN (?) AND NOT EXISTS (SELECT 1 FROM product_reviews r WHERE r.order_item_id = oi.id) LIMIT 1`,
    [req.customer.id, Number(req.params.productId) || 0, PAID_STATUSES]);
  res.json({ success: true, orderItemId: rows[0] ? rows[0].id : null });
});
exports.createReview = asyncHandler(async (req, res) => {
  const itemId = v.int(req.body.orderItemId, 'Order item', { min: 1 });
  const rating = v.int(req.body.rating, 'Rating', { min: 1, max: 5 });
  const comment = v.text(req.body.comment, 'Review', { min: 5, max: 1000 });
  const [[it]] = await pool.query(
    `SELECT oi.id, oi.product_id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.id = ? AND o.customer_id = ? AND o.status IN (?)`,
    [itemId, req.customer.id, PAID_STATUSES]);
  if (!it) throw new HttpError(403, 'Only customers who purchased this product can review it');
  try {
    await pool.query('INSERT INTO product_reviews (product_id, customer_id, order_item_id, rating, comment) VALUES (?,?,?,?,?)', [it.product_id, req.customer.id, itemId, rating, comment]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You have already reviewed this purchase');
    throw e;
  }
  res.status(201).json({ success: true, message: 'Thank you! Your review will appear once approved.' });
});
