const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireAdmin } = require('../middleware/auth');
const { imageUpload } = require('../middleware/upload');
const a = require('../controllers/admin/adminController');
const p = require('../controllers/admin/productAdmin');
const o = require('../controllers/admin/orderAdmin');
const c = require('../controllers/admin/contentAdmin');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' } });
router.post('/login', loginLimiter, a.login);
router.post('/logout', a.logout);

router.use(requireAdmin); // everything below needs an admin session
router.get('/me', a.me);
router.put('/profile', a.updateProfile);
router.get('/dashboard', a.dashboard);
router.get('/reports', a.reports);

const productImages = imageUpload('products', 'multi');
router.get('/products', p.list);
router.post('/products', productImages, p.create);
router.get('/products/:id', p.get);
router.put('/products/:id', productImages, p.update);
router.patch('/products/:id/toggle', p.toggle);
router.delete('/products/:id', p.remove);
router.delete('/products/:id/images/:imageId', p.deleteImage);
router.put('/products/:id/images/:imageId/primary', p.makePrimary);

router.get('/orders', o.list);
router.get('/orders/:id', o.detail);
router.get('/orders/:id/invoice', o.invoice);
router.put('/orders/:id/status', o.updateStatus);

router.get('/customers', a.customers);
router.get('/customers/:id', a.customerDetail);
router.get('/reviews', a.reviews);
router.put('/reviews/:id', a.reviewStatus);
router.delete('/reviews/:id', a.reviewDelete);
router.get('/coupons', a.coupons);
router.post('/coupons', a.couponSave);
router.put('/coupons/:id', a.couponSave);
router.delete('/coupons/:id', a.couponDelete);

const bannerImg = imageUpload('banners', 'banner'); const igImg = imageUpload('instagram');
router.get('/banners', c.banners.list); router.post('/banners', bannerImg, c.banners.save); router.put('/banners/:id', bannerImg, c.banners.save); router.delete('/banners/:id', c.banners.remove);
router.get('/instagram', c.instagram.list); router.post('/instagram', igImg, c.instagram.save); router.put('/instagram/:id', igImg, c.instagram.save); router.delete('/instagram/:id', c.instagram.remove);
router.get('/testimonials', c.testimonials.list); router.post('/testimonials', c.testimonials.save); router.put('/testimonials/:id', c.testimonials.save); router.delete('/testimonials/:id', c.testimonials.remove);

router.get('/settings', a.getSettings);
router.put('/settings', a.saveSettings);
router.get('/messages', a.messages);
router.put('/messages/:id/read', a.messageRead);

module.exports = router;
