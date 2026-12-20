const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { port, isProd } = require('./config/env');
const { pool } = require('./config/db');
const { notFound, errorHandler, asyncHandler } = require('./middleware/errorHandler');
const { originCheck } = require('./middleware/auth');
const { startCleanupJob } = require('./services/orderService');
const pay = require('./controllers/paymentController');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const directives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://accounts.google.com'],
  frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://accounts.google.com'],
  connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://checkout.razorpay.com', 'https://accounts.google.com'],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: ["'self'", 'data:', 'https:'],
  formAction: ["'self'"],
  objectSrc: ["'none'"],
};
if (!isProd) directives.upgradeInsecureRequests = null; // allow plain http on localhost
app.use(helmet({
  contentSecurityPolicy: { directives },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
}));

// Razorpay webhook needs the raw body for signature verification, so it is mounted before express.json().
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), pay.webhook);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 1000, standardHeaders: true, legacyHeaders: false }));
app.use('/api', originCheck);

app.get('/api/health', asyncHandler(async (req, res) => {
  let database = 'down';
  try { await pool.query('SELECT 1'); database = 'up'; } catch (e) { /* reported below */ }
  res.status(database === 'up' ? 200 : 503).json({ success: true, status: 'ok', database });
}));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes'));

app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: isProd ? '7d' : 0, index: false, dotfiles: 'ignore' }));
app.use(express.static(path.join(__dirname, '..', 'frontend'), { extensions: ['html'], dotfiles: 'ignore' }));

app.use(notFound);
app.use(errorHandler);

app.listen(port, () => {
  console.log(`ISHEN server running on http://localhost:${port}`);
  startCleanupJob();
});
