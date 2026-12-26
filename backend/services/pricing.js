const { HttpError } = require('../middleware/errorHandler');
const settings = require('./settings');
const { round2 } = require('../utils/validate');

const INDIAN_STATES = ['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Lakshadweep','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];

async function deliveryCharge(state) {
  const s = await settings.publicSettings();
  return state === 'Maharashtra' ? s.delivery_maharashtra : s.delivery_other;
}

async function evaluateCoupon(db, code, subtotal, {
  lock = false,
  customerId = null
} = {}) {
  const c = String(code || '').trim().toUpperCase();

  if (!c) return { coupon: null, discount: 0 };

  const [rows] = await db.query(
    `SELECT * FROM coupons WHERE code = ? ${lock ? 'FOR UPDATE' : ''}`,
    [c]
  );

  const cp = rows[0];

  if (!cp || !cp.is_active) {
    throw new HttpError(400, 'This coupon code is not valid');
  }

  if (cp.expires_at && new Date(cp.expires_at) < new Date()) {
    throw new HttpError(400, 'This coupon has expired');
  }

  if (cp.usage_limit !== null && cp.used_count >= cp.usage_limit) {
    throw new HttpError(400, 'This coupon has reached its usage limit');
  }

  // Birthday coupon validation
  const [birthdayRows] = await db.query(
    'SELECT * FROM birthday_coupons WHERE coupon_id = ?',
    [cp.id]
  );

  if (birthdayRows.length > 0) {
    const birthdayCoupon = birthdayRows[0];

    if (!customerId || Number(customerId) !== Number(birthdayCoupon.customer_id)) {
      throw new HttpError(400, 'This birthday coupon belongs to another customer');
    }

    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata'
    });

    const validOn = String(birthdayCoupon.valid_on).slice(0, 10);

    if (today !== validOn) {
      throw new HttpError(400, 'This birthday coupon is valid only on your birthday');
    }

    if (birthdayCoupon.used_at) {
      throw new HttpError(400, 'This birthday coupon has already been used');
    }
  }

  if (subtotal < Number(cp.min_order_value)) {
    throw new HttpError(
      400,
      `Add items worth ₹${cp.min_order_value} or more to use this coupon`
    );
  }

  let discount = cp.discount_type === 'percent'
    ? (subtotal * Number(cp.discount_value)) / 100
    : Number(cp.discount_value);

  if (cp.max_discount !== null) {
    discount = Math.min(discount, Number(cp.max_discount));
  }

  discount = round2(Math.min(discount, subtotal));

  return { coupon: cp, discount };
}

// Builds a priced quote from [{productId, quantity}]. strict=true throws on stock problems (used for orders).
async function buildQuote(db, {
  items,
  couponCode,
  state,
  customerId = null,
  forUpdate = false,
  strict = false
}) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Your cart is empty');
  if (items.length > 50) throw new HttpError(400, 'Too many items');
  const merged = new Map();
  for (const it of items) {
    const id = Number(it.productId); const qty = Number(it.quantity);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 99) throw new HttpError(400, 'Invalid cart item');
    merged.set(id, (merged.get(id) || 0) + qty);
  }
  const ids = [...merged.keys()];
  const [prods] = await db.query(
    `SELECT p.id, p.name, p.slug, p.mrp, p.price, p.stock, p.is_active,
      (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image
     FROM products p WHERE p.id IN (?) ${forUpdate ? 'FOR UPDATE' : ''}`, [ids]);
  const byId = new Map(prods.map((p) => [p.id, p]));
  const lines = []; const issues = [];
  for (const [id, qty] of merged) {
    const p = byId.get(id);
    if (!p || !p.is_active) { issues.push({ productId: id, message: 'A product in your cart is no longer available' }); continue; }
    if (p.stock < 1) issues.push({ productId: id, message: `${p.name} is out of stock` });
    else if (qty > p.stock) issues.push({ productId: id, message: `Only ${p.stock} of ${p.name} available` });
    lines.push({
      productId: id, name: p.name, slug: p.slug, image: p.image, mrp: Number(p.mrp), price: Number(p.price),
      stock: p.stock, quantity: qty, lineTotal: round2(Number(p.price) * qty),
    });
  }
  if (strict && issues.length) throw new HttpError(409, issues[0].message);
  const subtotal = round2(lines.reduce((a, l) => a + l.lineTotal, 0));
  let couponResult = { coupon: null, discount: 0 }; let couponError = null;
  if (couponCode) {
    try { couponResult = await evaluateCoupon(db, couponCode, subtotal, {
  lock: forUpdate,
  customerId
}); }
    catch (e) { if (strict) throw e; couponError = e.message; }
  }
  const delivery = state ? await deliveryCharge(state) : null;
  const total = delivery === null ? null : round2(subtotal - couponResult.discount + delivery);
  return {
    lines, issues, subtotal, discount: couponResult.discount, couponCode: couponResult.coupon ? couponResult.coupon.code : null,
    coupon: couponResult.coupon, couponError, delivery, total,
  };
}

module.exports = { INDIAN_STATES, deliveryCharge, evaluateCoupon, buildQuote };
