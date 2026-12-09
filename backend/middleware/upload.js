
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { HttpError } = require('./errorHandler');
const cloudinary = require('../config/cloudinary');

const ROOT = path.join(__dirname, '..', 'uploads');

const EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

// Validate actual image content using its buffer.
function sniff(buffer) {
  if (!buffer || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    buffer.slice(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return 'image/png';
  }

  if (
    buffer.slice(0, 4).toString() === 'RIFF' &&
    buffer.slice(8, 12).toString() === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

// Upload a memory buffer to Cloudinary.
function uploadToCloudinary(buffer, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        allowed_formats: ['jpg', 'png', 'webp'],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.end(buffer);
  });
}

// Extract public_id from a Cloudinary image URL.
function getCloudinaryPublicId(imageUrl) {
  try {
    const parsed = new URL(imageUrl);

    if (parsed.hostname !== 'res.cloudinary.com') return null;

    const marker = '/image/upload/';
    const position = parsed.pathname.indexOf(marker);

    if (position === -1) return null;

    let publicId = parsed.pathname.slice(position + marker.length);

    // Remove Cloudinary version prefix, if present.
    publicId = publicId.replace(/^v\d+\//, '');

    // Remove file extension.
    publicId = publicId.replace(/\.[^/.]+$/, '');

    return publicId || null;
  } catch {
    return null;
  }
}

// Delete either a Cloudinary image or an older local upload.
function removeFile(imageUrl) {
  if (!imageUrl) return;

  if (imageUrl.startsWith('/uploads/')) {
    const full = path.join(ROOT, imageUrl.replace('/uploads/', ''));

    if (full.startsWith(ROOT)) {
      fs.unlink(full, () => {});
    }
    return;
  }

  const publicId = getCloudinaryPublicId(imageUrl);
  if (!publicId) return;

  cloudinary.uploader
    .destroy(publicId, { resource_type: 'image' })
    .catch((error) => {
      console.error('Cloudinary image deletion failed:', error.message);
    });
}

// kind: 'single' (field "image") or 'multi' (field "images", up to 8)
// 'banner' accepts desktop "image" and mobile "mobile_image".
function imageUpload(folder, kind = 'single') {
  const m = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024,
      files: 8,
    },
    fileFilter: (req, file, cb) => {
      if (EXT[file.mimetype]) return cb(null, true);
      cb(new HttpError(400, 'Only JPG, PNG or WebP images are allowed'));
    },
  });

  const handler =
    kind === 'multi'
      ? m.array('images', 8)
      : kind === 'banner'
        ? m.fields([
            { name: 'image', maxCount: 1 },
            { name: 'mobile_image', maxCount: 1 },
          ])
        : m.single('image');

  return (req, res, next) => {
    handler(req, res, async (err) => {
      if (err) {
        return next(
          err instanceof multer.MulterError
            ? new HttpError(
                400,
                err.code === 'LIMIT_FILE_SIZE'
                  ? 'Each image must be under 5 MB'
                  : err.message
              )
            : err
        );
      }

      const files = Array.isArray(req.files)
        ? req.files
        : req.files
          ? Object.values(req.files).flat()
          : req.file
            ? [req.file]
            : [];

      // Validate every image before uploading anything.
      const invalid = files.filter(
        (file) => sniff(file.buffer) !== file.mimetype
      );

      if (invalid.length) {
        return next(
          new HttpError(400, 'One of the files is not a valid image')
        );
      }

      const uploaded = [];

      try {
        // Upload sequentially so successful uploads can be cleaned up on failure.
        for (const file of files) {
          const result = await uploadToCloudinary(file.buffer, folder);

          file.url = result.secure_url;
          file.public_id = result.public_id;

          uploaded.push(result.public_id);
        }

        next();
      } catch (error) {
        // Clean up any images uploaded before the failure.
        for (const publicId of uploaded) {
          try {
            await cloudinary.uploader.destroy(publicId, {
              resource_type: 'image',
            });
          } catch (cleanupError) {
            console.error(
              'Cloudinary cleanup failed:',
              cleanupError.message
            );
          }
        }

        console.error('Cloudinary upload failed:', error.message);
        next(new HttpError(500, 'Image upload failed. Please try again.'));
      }
    });
  };
}

module.exports = { imageUpload, removeFile };
