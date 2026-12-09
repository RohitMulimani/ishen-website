require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });

const isProd = process.env.NODE_ENV === 'production';

// Secrets must be set in production; dev falls back to obvious placeholders.
function secret(name) {
  const v = process.env[name];
  if (!v && isProd) throw new Error(`Missing required env var: ${name}`);
  return v || `dev-only-${name.toLowerCase()}`;
}

// Razorpay production validation
if (
  isProd &&
  (!process.env.RAZORPAY_KEY_ID ||
   !process.env.RAZORPAY_KEY_SECRET)
) {
  throw new Error('Razorpay credentials are required in production');
}

module.exports = {
  isProd,
  port: Number(process.env.PORT) || 5000,
  appUrl: process.env.APP_URL || 'http://localhost:5000',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'ishen_ecommerce',
    ssl: process.env.DB_HOST
    ? { minVersion: 'TLSv1.2' }
    : undefined,
  },
  jwt: {
    customerSecret: secret('CUSTOMER_JWT_SECRET'),
    adminSecret: secret('ADMIN_JWT_SECRET'),
    customerExpires: process.env.JWT_EXPIRES_IN || '7d',
    adminExpires: process.env.ADMIN_JWT_EXPIRES_IN || '8h',
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
  },
};
