
const path = require('path');
const fs = require('fs');
require('dotenv').config({
  path: path.resolve(__dirname, '../../.env')
});

const { pool } = require('../config/db');
const cloudinary = require('../config/cloudinary');

const UPLOADS = path.resolve(__dirname, '../uploads');

async function migrateTable(table, column, folder, extraWhere = '') {
  const [rows] = await pool.query(
    `SELECT id, ${column} AS image_url FROM ${table}
     WHERE ${column} LIKE '/uploads/%' ${extraWhere}`
  );

  console.log(`\n${table}: ${rows.length} images found`);

  for (const row of rows) {
    const relativePath = row.image_url.replace(/^\/uploads\//, '');
    const filePath = path.join(UPLOADS, relativePath);

    if (!fs.existsSync(filePath)) {
      console.log(`MISSING: ${filePath}`);
      continue;
    }

    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder,
        resource_type: 'image'
      });

      await pool.query(
        `UPDATE ${table} SET ${column} = ? WHERE id = ?`,
        [result.secure_url, row.id]
      );

      console.log(`Uploaded: ${relativePath}`);
    } catch (error) {
      console.error(`FAILED: ${relativePath}`, error.message);
    }
  }
}

async function main() {
  try {
    await migrateTable('product_images', 'image_url', 'products');

    await migrateTable('homepage_banners', 'image_url', 'banners');
    await migrateTable('homepage_banners', 'mobile_image_url', 'banners');

    await migrateTable('instagram_posts', 'image_url', 'instagram');

    console.log('\nImage migration completed!');
  } catch (error) {
    console.error('Migration error:', error);
  } finally {
    await pool.end();
  }
}

main();
