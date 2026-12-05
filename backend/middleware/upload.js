const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { HttpError } = require('./errorHandler');

const ROOT = path.join(__dirname, '..', 'uploads');
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

function sniff(file) {
  const b = Buffer.alloc(12);
  const fd = fs.openSync(file, 'r'); fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
const removeFile = (urlPath) => {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const full = path.join(ROOT, urlPath.replace('/uploads/', ''));
  if (full.startsWith(ROOT)) fs.unlink(full, () => {});
};

// kind: 'single' (field "image") or 'multi' (field "images", up to 8)
function imageUpload(folder, kind = 'single') {
  const dir = path.join(ROOT, folder);
  fs.mkdirSync(dir, { recursive: true });
  const m = multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + (EXT[file.mimetype] || '.bin')),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 8 },
    fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WebP images are allowed'))),
  });
  const handler = kind === 'multi'
  ? m.array('images', 8)
  : kind === 'banner'
    ? m.fields([
        { name: 'image', maxCount: 1 },
        { name: 'mobile_image', maxCount: 1 },
      ])
    : m.single('image');
  return (req, res, next) => handler(req, res, (err) => {
    if (err) return next(err instanceof multer.MulterError ? new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be under 5 MB' : err.message) : err);
    const files = Array.isArray(req.files)
  ? req.files
  : req.files
    ? Object.values(req.files).flat()
    : req.file
      ? [req.file]
      : [];
    const invalid = files.filter((f) => sniff(f.path) !== f.mimetype);
    if (invalid.length) {
      files.forEach((f) => fs.unlink(f.path, () => {}));
      return next(new HttpError(400, 'One of the files is not a valid image'));
    }
    files.forEach((f) => { f.url = `/uploads/${folder}/${f.filename}`; });
    next();
  });
}

module.exports = { imageUpload, removeFile };
