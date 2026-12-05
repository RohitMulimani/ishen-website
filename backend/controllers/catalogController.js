const { pool } = require('../config/db');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const settings = require('../services/settings');
const pricing = require('../services/pricing');
const { SALE } = require('../services/orderService');
const v = require('../utils/validate');

const CARD = `p.id, p.name, p.slug, p.mrp, p.price, p.stock, p.size_ml,
  (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image,
  (SELECT ROUND(AVG(rating),1) FROM product_reviews WHERE product_id = p.id AND status = 'approved') AS rating_avg,
  (SELECT COUNT(*) FROM product_reviews WHERE product_id = p.id AND status = 'approved') AS rating_count`;
const decorate = (p) => ({ ...p, discount_percent: p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0 });

exports.listProducts = asyncHandler(async (req, res) => {
  const q = String(req.query.search || '').trim().slice(0, 80);
  const params = []; let where = 'p.is_active = 1';
  if (q) { where += ' AND p.name LIKE ?'; params.push(`%${q.replace(/[%_]/g, '\\$&')}%`); }
  const [rows] = await pool.query(`SELECT ${CARD} FROM products p WHERE ${where} ORDER BY p.created_at DESC, p.id DESC`, params);
  res.json({ success: true, products: rows.map(decorate) });
});

exports.getProduct = asyncHandler(async (req, res) => {
  const key = String(req.params.key);
  const [[p]] = await pool.query(`SELECT ${CARD}, p.description FROM products p WHERE p.is_active = 1 AND (p.slug = ? OR p.id = ?)`, [key, Number(key) || 0]);
  if (!p) throw new HttpError(404, 'Product not found');
  const [images] = await pool.query('SELECT id, image_url FROM product_images WHERE product_id = ? ORDER BY sort_order, id', [p.id]);
  const [reviews] = await pool.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, SUBSTRING_INDEX(c.name, ' ', 1) AS customer_name
     FROM product_reviews r JOIN customers c ON c.id = r.customer_id
     WHERE r.product_id = ? AND r.status = 'approved' ORDER BY r.created_at DESC LIMIT 50`, [p.id]);
  const [related] = await pool.query(`SELECT ${CARD} FROM products p WHERE p.is_active = 1 AND p.id <> ? ORDER BY RAND() LIMIT 4`, [p.id]);
  res.json({ success: true, product: decorate(p), images, reviews, related: related.map(decorate) });
});

exports.home = asyncHandler(async (req, res) => {
 const [banners] = await pool.query('SELECT id, image_url, mobile_image_url, heading, description, button_text, button_link FROM homepage_banners WHERE is_active = 1 ORDER BY sort_order, id');
  const [featured] = await pool.query(`SELECT ${CARD} FROM products p WHERE p.is_active = 1 AND p.is_featured = 1 ORDER BY p.updated_at DESC LIMIT 8`);
  const [best] = await pool.query(
    `SELECT ${CARD}, COALESCE(s.sold,0) AS sold FROM products p
     LEFT JOIN (SELECT oi.product_id, SUM(oi.quantity) AS sold FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${SALE} GROUP BY oi.product_id) s ON s.product_id = p.id
     WHERE p.is_active = 1 AND (COALESCE(s.sold,0) > 0 OR p.is_best_seller = 1)
     ORDER BY sold DESC, p.is_best_seller DESC LIMIT 4`);
  const [testimonials] = await pool.query('SELECT id, customer_name, location, quote, rating FROM testimonials WHERE show_on_home = 1 ORDER BY sort_order, id DESC LIMIT 9');
  const [instagram] = await pool.query('SELECT id, image_url, post_url, caption FROM instagram_posts WHERE is_active = 1 ORDER BY sort_order, id DESC LIMIT 8');
  res.json({ success: true, banners, featured: featured.map(decorate), bestSellers: best.map(decorate), testimonials, instagram, settings: await settings.publicSettings() });
});

exports.publicSettings = asyncHandler(async (req, res) => {
  res.json({ success: true, settings: await settings.publicSettings(), states: pricing.INDIAN_STATES });
});

exports.contact = asyncHandler(async (req, res) => {
  const name = v.str(req.body.name, 'Name', { min: 2, max: 100 });
  const email = v.email(req.body.email);
  const mobile = req.body.mobile ? v.mobile(req.body.mobile) : null;
  const message = v.text(req.body.message, 'Message', { min: 10, max: 2000 });
  await pool.query('INSERT INTO contact_messages (name, email, mobile, message) VALUES (?,?,?,?)', [name, email, mobile, message]);
  res.status(201).json({ success: true });
});
