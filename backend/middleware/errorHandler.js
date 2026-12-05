const { isProd } = require('../config/env');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const notFound = (req, res, next) => {
  if (req.originalUrl.startsWith('/api/')) return next(new HttpError(404, 'Route not found'));
  next();
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status >= 500 && isProd ? 'Something went wrong' : err.message,
  });
};

// Lets async route handlers throw without try/catch.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { HttpError, notFound, errorHandler, asyncHandler };
