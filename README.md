# ISHEN – Premium Perfume E-commerce

HTML5 / CSS3 / vanilla JavaScript frontend · Node.js + Express backend · MySQL (`ishen_ecommerce`) · Razorpay.
Completely independent project: its own database, config and code.

## 1. Setup (about 10 minutes)

Requirements: Node.js 18+, MySQL 8+ (MariaDB 10.5+ also works).

```bash
# 1. Database (creates the ishen_ecommerce database, tables and default settings)
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql

# 2. A MySQL user just for this site
mysql -u root -p -e "CREATE USER 'ishen_user'@'localhost' IDENTIFIED BY 'a-strong-password'; GRANT ALL ON ishen_ecommerce.* TO 'ishen_user'@'localhost'; FLUSH PRIVILEGES;"

# 3. Configuration
cp .env.example .env        # then edit .env (DB password + the two JWT secrets)

# 4. Install and create your admin login
cd backend
npm install
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='choose-a-long-password' ADMIN_NAME='Your Name' npm run create-admin

# 5. Run
npm start                   # or: npm run dev   (auto-restart)
```

- Website: http://localhost:5000
- Admin panel: http://localhost:5000/admin/ (log in with the email and password from step 4)

The one Node process serves the website, the admin panel, the API and the uploaded images.

## 2. First things to do in the admin panel

1. **Settings** – set contact details, check the delivery charges (₹40 Maharashtra, ₹70 elsewhere), and enter your **Razorpay Key ID and Key Secret**. Online ordering stays disabled until keys are set.
2. **Products** – delete the three `ISHEN Sample` products and add yours. Upload product photos (put fragrance notes, family and occasions inside the photos). Tick *Featured* for homepage picks.
3. **Homepage** – add hero banners, Instagram posts. **Testimonials** – replace the sample one.
4. **Coupons** – a `WELCOME10` coupon (10%, min ₹999, max ₹300) is seeded; edit or delete it.
5. Read the policy pages (`frontend/*-policy.html`, `terms.html`, `faq.html`) and edit them to match your real business rules (dispatch time, return window, registered address, GST details). They are sensible starting templates, **not legal advice**.

## 3. Razorpay

1. Create a Razorpay account and use **Test mode** keys first (`rzp_test_...`).
2. Admin > Settings > paste Key ID and Key Secret. The secret is stored on the server only and never reaches the browser.
3. Recommended: add a webhook in the Razorpay dashboard (Settings > Webhooks):
   URL `https://YOUR-DOMAIN/api/payments/webhook`, events `payment.captured` and `order.paid`. Paste its secret in Admin > Settings > Webhook secret. This confirms orders even if a customer closes the browser right after paying.
4. Test with Razorpay's test cards/UPI, then switch to live keys.

How payment is protected: the server prices every order itself (never trusts browser prices), creates the Razorpay order, and confirms the order **only** after verifying Razorpay's HMAC signature. Repeated verification calls are idempotent, so there are no duplicate orders or double coupon use. Cancelled or failed payments release the stock. Unpaid orders expire after 20 minutes. Cancelling a paid order in the admin panel restores stock and attempts a Razorpay refund automatically (if the refund fails you are told to refund from the Razorpay dashboard).

## 4. Instagram

Posts are managed manually (Admin > Homepage > Instagram gallery): upload the image, paste the post link, and clicking the tile opens that post. This needs no API credentials and never breaks.

An *automatic* feed would require: an Instagram Business/Creator account linked to a Facebook Page, a Meta developer app, and the Instagram Graph API with a long-lived access token (refreshed about every 60 days). Ask if you want this added later.

## 5. Project structure

```
frontend/   pages (*.html), css/, js/, admin/ (admin panel)
backend/    server.js, config/, middleware/, controllers/ (+admin/), routes/, services/, scripts/, uploads/
database/   schema.sql, seed.sql
```

API overview: `/api/auth/*`, `/api/products`, `/api/cart/*`, `/api/orders`, `/api/payments/*`, `/api/account/*`, `/api/reviews`, `/api/admin/*` (admin session required).

## 6. Security summary

Passwords hashed with bcrypt (cost 12) · httpOnly SameSite cookies with signed JWTs, separate secrets for customers and admins · rate limiting on login, register and contact · parameterised SQL everywhere · server-side validation of all input, prices, stock and coupons · order and payment ownership checks · image uploads limited to JPG/PNG/WebP, 5 MB, verified by file signature, with random filenames · Helmet security headers and a Content-Security-Policy · cross-site write requests blocked · secrets only in `.env` or the server database.

## 7. Going live

- Set `NODE_ENV=production`, use HTTPS (e.g. nginx or Caddy in front of Node, or a host that provides it), and run Node with a process manager (pm2 / systemd).
- Product images are saved to `backend/uploads/` on the server's disk: **back this folder up**, and use a host with persistent storage (not an ephemeral platform filesystem).
- Back up the MySQL database regularly.
- Use `NODE_ENV=production` only after setting both JWT secrets, otherwise the server refuses to start.

## 8. Behaviour notes

- Customers must log in to check out; their cart is kept in the browser and synced to their account.
- Best sellers come from real paid sales; *Mark as best seller* additionally forces a product in.
- Only customers who bought a product (paid order) can review it, once per purchased item; reviews need admin approval.
- Order statuses: Payment Pending → Confirmed → Processing → Shipped → Out for Delivery → Delivered, or Cancelled. Only admins change statuses.
- Contact form messages appear in Admin > Messages.
