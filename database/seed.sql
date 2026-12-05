-- Default settings, a starter coupon and SAMPLE content. Delete the sample products/testimonials from the admin panel once you add your own.
USE ishen_ecommerce;

INSERT INTO website_settings (setting_key, setting_value) VALUES
 ('site_name','ISHEN'),
 ('tagline','Essence Beyond Elegance'),
 ('contact_email','hello@ishen.example'),
 ('contact_phone','+91 00000 00000'),
 ('contact_address','Mumbai, Maharashtra, India'),
 ('instagram_username','house_of_ishen'),
 ('delivery_maharashtra','40'),
 ('delivery_other','70'),
 ('razorpay_key_id',''),
 ('razorpay_key_secret',''),
 ('razorpay_webhook_secret','')
ON DUPLICATE KEY UPDATE setting_key = setting_key;

INSERT INTO coupons (code, discount_type, discount_value, min_order_value, max_discount, expires_at, usage_limit, is_active)
VALUES ('WELCOME10','percent',10,999,300,NULL,NULL,1)
ON DUPLICATE KEY UPDATE code = code;

INSERT INTO products (name, slug, description, size_ml, mrp, price, stock, is_active, is_featured) VALUES
 ('ISHEN Sample One','ishen-sample-one','Sample product. Replace with your own description from the admin panel.',50,2499,1799,25,1,1),
 ('ISHEN Sample Two','ishen-sample-two','Sample product. Replace with your own description from the admin panel.',50,2999,2199,20,1,1),
 ('ISHEN Sample Three','ishen-sample-three','Sample product. Replace with your own description from the admin panel.',50,2799,1999,15,1,0)
ON DUPLICATE KEY UPDATE slug = slug;

INSERT INTO testimonials (customer_name, location, quote, rating, show_on_home, sort_order) VALUES
 ('Sample Customer','Mumbai','Sample testimonial. Replace with real customer feedback from the admin panel.',5,1,1);
