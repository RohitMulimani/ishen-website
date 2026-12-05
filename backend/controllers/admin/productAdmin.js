const { pool, withTransaction } = require('../../config/db');
const { HttpError, asyncHandler } = require('../../middleware/errorHandler');
const { removeFile } = require('../../middleware/upload');
const v = require('../../utils/validate');

const fields = (b) => {
  const f = {
    name: v.str(b.name, 'Name', { min: 2, max: 150 }), description: v.text(b.description, 'Description', { optional: true, max: 5000 }),
    mrp: v.money(b.mrp, 'MRP', { min: 1 }), price: v.money(b.price, 'Selling price', { min: 1 }), stock: v.int(b.stock, 'Stock', { min: 0, max: 100000 }),
    is_active: v.bool(b.is_active), is_featured: v.bool(b.is_featured), is_best_seller: v.bool(b.is_best_seller),
  };
  if (f.price > f.mrp) throw new HttpError(400, 'Selling price cannot be higher than MRP');
  return f;
};
async function uniqueSlug(conn, name, ignoreId = 0) {
  const base = v.slugify(name); let slug = base; let n = 1;
  for (;;) {
    const [r] = await conn.query('SELECT id FROM products WHERE slug = ? AND id <> ?', [slug, ignoreId]);
    if (!r.length) return slug;
    slug = `${base}-${++n}`;
  }
}
async function addImages(conn, productId, files) {
  if (!files || !files.length) return;
  const [[m]] = await conn.query('SELECT COALESCE(MAX(sort_order),0) m FROM product_images WHERE product_id = ?', [productId]);
  let order = m.m;
  for (const f of files) await conn.query('INSERT INTO product_images (product_id, image_url, sort_order) VALUES (?,?,?)', [productId, f.url, ++order]);
}

exports.list = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.*, (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image,
      (SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN ('Payment Pending','Cancelled')) AS sold
     FROM products p ORDER BY p.id DESC`);
  res.json({ success: true, products: rows });
});
exports.get = asyncHandler(async (req, res) => {
  const [[p]] = await pool.query('SELECT * FROM products WHERE id = ?', [Number(req.params.id) || 0]);
  if (!p) throw new HttpError(404, 'Product not found');
  const [images] = await pool.query('SELECT id, image_url, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order, id', [p.id]);
  res.json({ success: true, product: p, images });
});
exports.create = asyncHandler(async (req, res) => {
  let f; try { f = fields(req.body); } catch (e) { (req.files || []).forEach((x) => removeFile(x.url)); throw e; }
  const id = await withTransaction(async (conn) => {
    const slug = await uniqueSlug(conn, f.name);
    const [r] = await conn.query('INSERT INTO products SET ?', [{ ...f, slug, size_ml: 50 }]);
    await addImages(conn, r.insertId, req.files);
    return r.insertId;
  });
  res.status(201).json({ success: true, id });
});
exports.update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  let f; try { f = fields(req.body); } catch (e) { (req.files || []).forEach((x) => removeFile(x.url)); throw e; }
  await withTransaction(async (conn) => {
    const [[p]] = await conn.query('SELECT id, name FROM products WHERE id = ? FOR UPDATE', [id]);
    if (!p) throw new HttpError(404, 'Product not found');
    const slug = p.name === f.name ? undefined : await uniqueSlug(conn, f.name, id);
    await conn.query('UPDATE products SET ? WHERE id = ?', [slug ? { ...f, slug } : f, id]);
    await addImages(conn, id, req.files);
  });
  res.json({ success: true });
});
exports.deleteImage = asyncHandler(async (req, res) => {
  const [[img]] = await pool.query('SELECT * FROM product_images WHERE id = ? AND product_id = ?', [Number(req.params.imageId) || 0, Number(req.params.id) || 0]);
  if (!img) throw new HttpError(404, 'Image not found');
  await pool.query('DELETE FROM product_images WHERE id = ?', [img.id]); removeFile(img.image_url);
  res.json({ success: true });
});
exports.makePrimary = asyncHandler(async (req, res) => {
  const [[m]] = await pool.query('SELECT COALESCE(MIN(sort_order),0) m FROM product_images WHERE product_id = ?', [Number(req.params.id) || 0]);
  await pool.query('UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ?', [m.m - 1, Number(req.params.imageId) || 0, Number(req.params.id) || 0]);
  res.json({ success: true });
});
exports.toggle = asyncHandler(async (req, res) => {
  const col = v.oneOf(req.body.field, ['is_active', 'is_featured', 'is_best_seller'], 'field');
  await pool.query(`UPDATE products SET ${col} = ? WHERE id = ?`, [v.bool(req.body.value), Number(req.params.id) || 0]);
  res.json({ success: true });
});
// Products with orders are deactivated (order history needs them); unused products are removed with their images.
exports.remove = asyncHandler(async (req, res) => {
  const id = Number(req.params.id) || 0;
  const [[u]] = await pool.query('SELECT COUNT(*) n FROM order_items WHERE product_id = ?', [id]);
  if (u.n) { await pool.query('UPDATE products SET is_active = 0, is_featured = 0 WHERE id = ?', [id]); return res.json({ success: true, deactivated: true }); }
  const [imgs] = await pool.query('SELECT image_url FROM product_images WHERE product_id = ?', [id]);
  await pool.query('DELETE FROM products WHERE id = ?', [id]);
  imgs.forEach((i) => removeFile(i.image_url));
  res.json({ success: true, deactivated: false });
});
