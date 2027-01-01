INSERT OR IGNORE INTO categories (name, slug, description) VALUES
  ('جرابات', 'cases', 'حماية وأناقة لموبايلك.'),
  ('شواحن', 'chargers', 'طاقة آمنة وسرعة مناسبة.'),
  ('كابلات', 'cables', 'شحن أسرع وأداء يعتمد عليه.'),
  ('هاند فري', 'handsfree', 'اختيارات عملية للاستخدام اليومي.'),
  ('ساعات', 'watches', 'تابع يومك بستايل عصري.'),
  ('باور بانك', 'باور-بانك', 'اختيارات عملية للاستخدام اليومي.');

INSERT OR IGNORE INTO products (id, name, category, price, old_price, image, badge, description) VALUES
  (1, 'جراب حماية شفاف', 'جرابات', 180, 220, '/assets/products/case-featured.jpg', 'الأكثر مبيعاً', 'جراب شفاف أنيق يساعد على حماية الموبايل.'),
  (2, 'جراب موبايل أنيق', 'جرابات', 250, NULL, '/assets/products/case-elegant.jpg', NULL, 'تصميم عملي وأنيق للاستخدام اليومي.'),
  (3, 'جراب حماية قوي', 'جرابات', 320, 370, '/assets/products/case-strong.jpg', 'عرض', 'اختيار عملي للاستخدام اليومي.'),
  (4, 'شاحن سريع USB-C', 'شواحن', 450, 520, '/assets/products/charger-fast.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (5, 'شاحن لاسلكي', 'شواحن', 590, NULL, '/assets/products/charger-wireless.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (6, 'رأس شاحن USB-C', 'شواحن', 300, NULL, '/assets/products/charger-head.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (7, 'كابل Type-C سريع', 'كابلات', 140, 180, '/assets/products/cable-fast.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (8, 'كابل شحن', 'كابلات', 190, NULL, '/assets/products/cable-charge.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (9, 'كابل متعدد الاستخدام', 'كابلات', 220, NULL, '/assets/products/cable-multi.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (10, 'سماعة بلوتوث', 'هاند فري', 650, 750, '/assets/products/headphones-red.jpg', 'مميز', 'اختيار عملي للاستخدام اليومي.'),
  (11, 'هاند فري سلك', 'هاند فري', 160, NULL, '/assets/products/handsfree-wired.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (12, 'سماعة لاسلكية', 'هاند فري', 890, NULL, '/assets/products/headphones-white.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (13, 'ساعة ذكية', 'ساعات', 1250, 1450, '/assets/products/watch-smart.jpg', 'جديد', 'اختيار عملي للاستخدام اليومي.'),
  (14, 'ساعة رياضية', 'ساعات', 990, NULL, '/assets/products/watch-sport.jpg', NULL, 'اختيار عملي للاستخدام اليومي.'),
  (15, 'ساعة Smart Watch', 'ساعات', 1490, NULL, '/assets/products/watch-classic.jpg', NULL, 'اختيار عملي للاستخدام اليومي.');
