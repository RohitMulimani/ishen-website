
const crypto = require('crypto');
const { pool } = require('../config/db');
const { sendBirthdayEmail } = require('./emailService');

function getIndiaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = {};
  for (const part of parts) {
    values[part.type] = part.value;
  }

  return `${values.year}-${values.month}-${values.day}`;
}

function generateCouponCode() {
  return `ISHENBDAY-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

async function createOrGetBirthdayCoupon(customer, today) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [existing] = await conn.query(
      `SELECT bc.id, bc.coupon_id, bc.email_sent_at,
              c.code
       FROM birthday_coupons bc
       JOIN coupons c ON c.id = bc.coupon_id
       WHERE bc.customer_id = ?
       AND bc.birthday_year = ?
       FOR UPDATE`,
      [customer.id, Number(today.slice(0, 4))]
    );

    if (existing.length > 0) {
      await conn.commit();
      return existing[0];
    }

    let couponCode;
    let result;

    // Generate a unique coupon code.
    for (let attempt = 0; attempt < 5; attempt++) {
      couponCode = generateCouponCode();

      try {
        const [coupon] = await conn.query(
          `INSERT INTO coupons
           (code, discount_type, discount_value, min_order_value,
            max_discount, expires_at, usage_limit, used_count, is_active)
           VALUES (?, 'fixed', 100, 499, 100, ?, 1, 0, 1)`,
          [couponCode, `${today} 23:59:59`]
        );

        result = coupon;
        break;
      } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY') throw error;
      }
    }

    if (!result) {
      throw new Error('Could not generate a unique birthday coupon');
    }

    await conn.query(
      `INSERT INTO birthday_coupons
       (customer_id, coupon_id, birthday_year, valid_on)
       VALUES (?, ?, ?, ?)`,
      [customer.id, result.insertId, Number(today.slice(0, 4)), today]
    );

    await conn.commit();

    return {
      coupon_id: result.insertId,
      code: couponCode,
      email_sent_at: null
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function sendBirthdayOffers() {
  const today = getIndiaDate();
  const [year, month, day] = today.split('-').map(Number);

  const [customers] = await pool.query(
    `SELECT id, name, email
     FROM customers
     WHERE birthday_offers_opt_in = 1
     AND dob IS NOT NULL
     AND MONTH(dob) = ?
     AND DAY(dob) = ?`,
    [month, day]
  );

  const summary = {
    date: today,
    customers: customers.length,
    emailsSent: 0,
    skipped: 0,
    failed: 0
  };

  for (const customer of customers) {
    try {
      const birthdayCoupon = await createOrGetBirthdayCoupon(
        customer,
        today
      );

      if (birthdayCoupon.email_sent_at) {
        summary.skipped++;
        continue;
      }

      await sendBirthdayEmail(
        customer.email,
        customer.name,
        birthdayCoupon.code
      );

      await pool.query(
        `UPDATE birthday_coupons
         SET email_sent_at = NOW()
         WHERE coupon_id = ?
         AND customer_id = ?
         AND email_sent_at IS NULL`,
        [birthdayCoupon.coupon_id, customer.id]
      );

      summary.emailsSent++;
    } catch (error) {
      console.error(
        `Birthday offer failed for customer ID ${customer.id}:`,
        error.message
      );
      summary.failed++;
    }
  }

  return summary;
}

module.exports = {
  sendBirthdayOffers
};
