const mysql = require('mysql2/promise');
const { db } = require('./env');

// Single pool for the dedicated ishen_ecommerce database.
// All queries must use placeholders (?) - never string concatenation.
const pool = mysql.createPool({
  ...db,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  dateStrings: true,
  timezone: 'local',
});

// Helper for critical operations (orders, payments, stock, coupons).
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };
