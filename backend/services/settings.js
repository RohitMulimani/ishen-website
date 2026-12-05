const { pool } = require('../config/db');
const cfg = require('../config/env');

let cache = null; let at = 0;
async function all() {
  if (cache && Date.now() - at < 30000) return cache;
  const [rows] = await pool.query('SELECT setting_key k, setting_value v FROM website_settings');
  cache = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  at = Date.now();
  return cache;
}
const invalidate = () => { cache = null; };
async function razorpay() {
  const s = await all();
  return {
    keyId: s.razorpay_key_id || cfg.razorpay.keyId,
    keySecret: s.razorpay_key_secret || cfg.razorpay.keySecret,
    webhookSecret: s.razorpay_webhook_secret || '',
  };
}
async function publicSettings() {
  const s = await all();
  return {
    site_name: s.site_name || 'ISHEN', tagline: s.tagline || 'Essence Beyond Elegance',
    contact_email: s.contact_email || '', contact_phone: s.contact_phone || '', contact_address: s.contact_address || '',
    instagram_username: s.instagram_username || 'house_of_ishen',
    delivery_maharashtra: Number(s.delivery_maharashtra ?? 40), delivery_other: Number(s.delivery_other ?? 70),
  };
}
module.exports = { all, invalidate, razorpay, publicSettings };
