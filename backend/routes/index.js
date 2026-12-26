const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireCustomer, optionalCustomer } = require('../middleware/auth');
const auth = require('../controllers/authController');
const catalog = require('../controllers/catalogController');
const cart = require('../controllers/cartController');
const orders = require('../controllers/orderController');
const pay = require('../controllers/paymentController');
const acct = require('../controllers/accountController');
const crypto = require('crypto');
const birthday = require('../services/birthdayService');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts. Please try again in a few minutes.' } });
const writeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests. Please try again later.' } });

router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/verify-otp', authLimiter, auth.verifyOTP);
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/google', authLimiter, auth.googleLogin);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', optionalCustomer, auth.me);

router.get('/home', catalog.home);
router.get('/settings', catalog.publicSettings);
router.get('/products', catalog.listProducts);
router.get('/products/:key', catalog.getProduct);
router.post('/contact', writeLimiter, catalog.contact);

router.post('/cart/quote', optionalCustomer, cart.quote);
router.get('/cart', requireCustomer, cart.get);
router.put('/cart', requireCustomer, cart.replace);

router.post('/orders', requireCustomer, orders.create);
router.get('/orders', requireCustomer, orders.list);
router.get('/orders/:id', requireCustomer, orders.detail);
router.post('/payments/verify', requireCustomer, pay.verify);
router.post('/payments/fail', requireCustomer, pay.fail);

router.get('/account', requireCustomer, acct.getProfile);
router.put('/account', requireCustomer, acct.updateProfile);
router.put('/account/password', requireCustomer, authLimiter, acct.changePassword);
router.get('/account/addresses', requireCustomer, acct.listAddresses);
router.post('/account/addresses', requireCustomer, acct.saveAddress);
router.put('/account/addresses/:id', requireCustomer, acct.saveAddress);
router.delete('/account/addresses/:id', requireCustomer, acct.deleteAddress);
router.get('/account/reviews', requireCustomer, acct.myReviews);
router.get('/reviews/eligibility/:productId', requireCustomer, acct.eligibility);
router.post('/reviews', requireCustomer, acct.createReview);

// Protected Birthday Automation Endpoint
router.post('/birthday/send', async (req, res, next) => {
  try {
    const secret = process.env.BIRTHDAY_CRON_SECRET;
    const provided = req.get('x-birthday-secret') || '';

    if (!secret || !provided) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const expectedBuffer = Buffer.from(secret);
    const providedBuffer = Buffer.from(provided);

    if (
      expectedBuffer.length !== providedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const result = await birthday.sendBirthdayOffers();

    res.json({
      success: true,
      message: 'Birthday automation completed',
      result
    });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
