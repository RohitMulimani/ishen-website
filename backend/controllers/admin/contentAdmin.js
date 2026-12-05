const { pool } = require('../../config/db');
const { HttpError, asyncHandler } = require('../../middleware/errorHandler');
const { removeFile } = require('../../middleware/upload');
const v = require('../../utils/validate');

// Small factory for table-backed lists with optional single image.
function crud(table, { image = false, build }) {
  return {
    list: asyncHandler(async (req, res) => { const [rows] = await pool.query(`SELECT * FROM ${table} ORDER BY sort_order, id DESC`); res.json({ success: true, items: rows }); }),
    save: asyncHandler(async (req, res) => {
      const id = Number(req.params.id) || 0;
      let data; try { data = build(req.body, !!(req.file || id)); } catch (e) { if (req.file) removeFile(req.file.url); throw e; }
      if (image && req.file) data.image_url = req.file.url;
      if (id) {
        const [[old]] = await pool.query(`SELECT * FROM ${table} WHERE id = ?`, [id]);
        if (!old) { if (req.file) removeFile(req.file.url); throw new HttpError(404, 'Not found'); }
        await pool.query(`UPDATE ${table} SET ? WHERE id = ?`, [data, id]);
        if (image && req.file) removeFile(old.image_url);
      } else {
        if (image && !req.file) throw new HttpError(400, 'Please upload an image');
        await pool.query(`INSERT INTO ${table} SET ?`, [data]);
      }
      res.json({ success: true });
    }),
    remove: asyncHandler(async (req, res) => {
      const [[old]] = await pool.query(`SELECT * FROM ${table} WHERE id = ?`, [Number(req.params.id) || 0]);
      if (old) { await pool.query(`DELETE FROM ${table} WHERE id = ?`, [old.id]); if (image) removeFile(old.image_url); }
      res.json({ success: true });
    }),
  };
}
const link = (s, label) => {
  const t = v.str(s, label, { optional: true, max: 255 });
  if (t && !/^(\/[^\s]*|https?:\/\/[^\s]+)$/.test(t)) throw new HttpError(400, `${label} must start with / or https://`);
  return t;
};

exports.banners = {
  list: asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT * FROM homepage_banners ORDER BY sort_order, id DESC'
    );
    res.json({ success: true, items: rows });
  }),

  save: asyncHandler(async (req, res) => {
    const id = Number(req.params.id) || 0;

    const desktopFile = req.files?.image?.[0] || null;
    const mobileFile = req.files?.mobile_image?.[0] || null;
    const uploadedFiles = [desktopFile, mobileFile].filter(Boolean);

    let old = null;

    try {
      const data = {
        heading: v.str(req.body.heading, 'Heading', { optional: true, max: 150 }),
        description: v.str(req.body.description, 'Description', { optional: true, max: 300 }),
        button_text: v.str(req.body.button_text, 'Button text', { optional: true, max: 40 }),
        button_link: link(req.body.button_link, 'Button link'),
        sort_order: v.int(req.body.sort_order || 0, 'Order', { min: 0, max: 999 }),
        is_active: v.bool(req.body.is_active),
      };

      if (id) {
        const [[existing]] = await pool.query(
          'SELECT * FROM homepage_banners WHERE id = ?',
          [id]
        );

        if (!existing) {
          throw new HttpError(404, 'Banner not found');
        }

        old = existing;

        if (desktopFile) data.image_url = desktopFile.url;
        if (mobileFile) data.mobile_image_url = mobileFile.url;

        await pool.query(
          'UPDATE homepage_banners SET ? WHERE id = ?',
          [data, id]
        );
      } else {
        if (!desktopFile) {
          throw new HttpError(400, 'Please upload a desktop banner image');
        }

        data.image_url = desktopFile.url;
        data.mobile_image_url = mobileFile ? mobileFile.url : null;

        await pool.query(
          'INSERT INTO homepage_banners SET ?',
          [data]
        );
      }
    } catch (e) {
      uploadedFiles.forEach(file => removeFile(file.url));
      throw e;
    }

    if (old) {
      if (desktopFile) removeFile(old.image_url);
      if (mobileFile) removeFile(old.mobile_image_url);
    }

    res.json({ success: true });
  }),

  remove: asyncHandler(async (req, res) => {
    const [[old]] = await pool.query(
      'SELECT * FROM homepage_banners WHERE id = ?',
      [Number(req.params.id) || 0]
    );

    if (old) {
      await pool.query(
        'DELETE FROM homepage_banners WHERE id = ?',
        [old.id]
      );

      removeFile(old.image_url);
      removeFile(old.mobile_image_url);
    }

    res.json({ success: true });
  }),
};
exports.instagram = crud('instagram_posts', { image: true, build: (b) => {
  const url = v.str(b.post_url, 'Post link', { max: 255 });
  if (!/^https:\/\/(www\.)?instagram\.com\/\S+$/.test(url)) throw new HttpError(400, 'Post link must be an https://instagram.com/... URL');
  return { post_url: url, caption: v.str(b.caption, 'Caption', { optional: true, max: 200 }), sort_order: v.int(b.sort_order || 0, 'Order', { min: 0, max: 999 }), is_active: v.bool(b.is_active) };
} });
exports.testimonials = crud('testimonials', { build: (b) => ({
  customer_name: v.str(b.customer_name, 'Customer name', { min: 2, max: 100 }), location: v.str(b.location, 'Location', { optional: true, max: 100 }),
  quote: v.text(b.quote, 'Testimonial', { min: 5, max: 600 }), rating: v.int(b.rating || 5, 'Rating', { min: 1, max: 5 }),
  show_on_home: v.bool(b.show_on_home), sort_order: v.int(b.sort_order || 0, 'Order', { min: 0, max: 999 }),
}) });
