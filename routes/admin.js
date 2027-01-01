const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const router = express.Router();
const dataDir = path.join(__dirname, "..", "data");
const productsFile = path.join(dataDir, "products.json");
const categoriesFile = path.join(dataDir, "categories.json");
const credentialsFile = path.join(dataDir, "admin-credentials.json");
const productsAssetsDir = path.join(__dirname, "..", "public", "assets", "products");
const DEFAULT_ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Marwan@2026";
const SESSION_COOKIE = "marwan_admin_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const adminSessions = new Map();
let adminCredentials = null;
fs.mkdirSync(productsAssetsDir, { recursive: true });

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: productsAssetsDir,
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname || ".jpg").toLowerCase() || ".jpg";
      callback(null, `product-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`);
    }
  }),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (/^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype)) return callback(null, true);
    callback(new Error("صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP."));
  }
});

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return fallback; }
}

function writeJson(file, value) {
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + "\n", "utf8");
  fs.renameSync(temp, file);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function getAdminCredentials() {
  if (adminCredentials) return adminCredentials;
  const stored = readJson(credentialsFile, null);
  if (stored?.username && stored?.salt && stored?.passwordHash) {
    adminCredentials = stored;
    return adminCredentials;
  }
  const salt = crypto.randomBytes(16).toString("hex");
  adminCredentials = {
    username: cleanText(DEFAULT_ADMIN_USERNAME, 120) || "admin",
    salt,
    passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD, salt)
  };
  writeJson(credentialsFile, adminCredentials);
  return adminCredentials;
}

function passwordMatches(password, credentials = getAdminCredentials()) {
  return safeEqual(hashPassword(password, credentials.salt), credentials.passwordHash);
}

function readProducts() { return readJson(productsFile, []); }
function readCategories() { return readJson(categoriesFile, []); }
function cleanText(value, max = 300) { return String(value ?? "").trim().slice(0, max); }
function toPrice(value) {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : null;
}
function nextId(products) { return products.reduce((max, product) => Math.max(max, Number(product.id) || 0), 0) + 1; }
function slugify(value) {
  return cleanText(value, 80).toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-+|-+$/g, "") || `section-${Date.now()}`;
}
function uniqueSlug(value, categories, ignoredSlug = "") {
  const base = slugify(value);
  let slug = base;
  let counter = 2;
  while (categories.some(category => category.slug === slug && category.slug !== ignoredSlug)) slug = `${base}-${counter++}`;
  return slug;
}
function publicCategory(category, products) {
  return { ...category, count: products.filter(product => product.category === category.name).length };
}

function parseCookies(header = "") {
  return header.split(";").reduce((cookies, part) => {
    const separator = part.indexOf("=");
    if (separator < 0) return cookies;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
    return cookies;
  }, {});
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left ?? ""));
  const b = Buffer.from(String(right ?? ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createSession() {
  const token = crypto.randomBytes(32).toString("hex");
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function sessionToken(req) {
  const token = parseCookies(req.headers.cookie || "")[SESSION_COOKIE];
  const expiresAt = token && adminSessions.get(token);
  if (!token || !expiresAt) return null;
  if (expiresAt < Date.now()) {
    adminSessions.delete(token);
    return null;
  }
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function setSessionCookie(res, token, maxAge = SESSION_TTL_MS / 1000) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(token)}; Max-Age=${Math.max(0, Math.floor(maxAge))}; HttpOnly; SameSite=Lax; Path=/${secure}`);
}

function requireAdminAuth(req, res, next) {
  const token = sessionToken(req);
  if (!token) return res.status(401).json({ success: false, message: "سجّل الدخول إلى لوحة الإدارة أولًا." });
  req.adminSessionToken = token;
  next();
}

function requireAdminPageAuth(req, res, next) {
  if (sessionToken(req)) return next();
  res.redirect(`/admin/login?next=${encodeURIComponent(req.originalUrl || "/admin/products")}`);
}

router.post("/login", (req, res) => {
  const credentials = getAdminCredentials();
  const username = cleanText(req.body.username, 120);
  const password = String(req.body.password || "");
  if (!safeEqual(username, credentials.username) || !passwordMatches(password, credentials)) {
    return res.status(401).json({ success: false, message: "اسم المستخدم أو كلمة المرور غير صحيحة." });
  }
  setSessionCookie(res, createSession());
  res.json({ success: true, username: credentials.username });
});

router.post("/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie || "")[SESSION_COOKIE];
  if (token) adminSessions.delete(token);
  setSessionCookie(res, "", 0);
  res.json({ success: true });
});

router.get("/session", requireAdminAuth, (req, res) => res.json({ success: true, username: getAdminCredentials().username }));

router.put("/credentials", requireAdminAuth, (req, res) => {
  const current = getAdminCredentials();
  const currentPassword = String(req.body.currentPassword || "");
  const username = cleanText(req.body.username, 120);
  const newPassword = String(req.body.newPassword || "");
  const passwordConfirmation = String(req.body.passwordConfirmation || "");
  if (!passwordMatches(currentPassword, current)) return res.status(401).json({ success: false, message: "كلمة المرور الحالية غير صحيحة." });
  if (!username) return res.status(400).json({ success: false, message: "اسم المستخدم مطلوب." });
  if (newPassword && newPassword.length < 8) return res.status(400).json({ success: false, message: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل." });
  if (newPassword && newPassword !== passwordConfirmation) return res.status(400).json({ success: false, message: "تأكيد كلمة المرور غير مطابق." });

  const next = { username, salt: current.salt, passwordHash: current.passwordHash };
  if (newPassword) {
    next.salt = crypto.randomBytes(16).toString("hex");
    next.passwordHash = hashPassword(newPassword, next.salt);
  }
  writeJson(credentialsFile, next);
  adminCredentials = next;
  adminSessions.clear();
  setSessionCookie(res, createSession());
  res.json({ success: true, username: next.username, message: "تم تحديث بيانات الدخول." });
});

router.get("/categories", requireAdminAuth, (req, res) => {
  const products = readProducts();
  res.json({ success: true, categories: readCategories().map(category => publicCategory(category, products)) });
});

router.get("/products", requireAdminAuth, (req, res) => {
  const products = readProducts();
  const q = cleanText(req.query.search, 100).toLowerCase();
  const category = cleanText(req.query.category, 100);
  const filtered = products.filter(product => {
    const matchesCategory = !category || category === "الكل" || product.category === category;
    const haystack = `${product.name} ${product.category} ${product.description || ""}`.toLowerCase();
    return matchesCategory && (!q || haystack.includes(q));
  });
  res.json({ success: true, count: filtered.length, products: filtered });
});

router.post("/upload", requireAdminAuth, imageUpload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: "اختر صورة من الجهاز أولًا." });
  res.status(201).json({ success: true, image: `/assets/products/${req.file.filename}`, filename: req.file.filename });
});

router.post("/categories", requireAdminAuth, (req, res) => {
  const name = cleanText(req.body.name, 80);
  const description = cleanText(req.body.description, 180);
  if (!name) return res.status(400).json({ success: false, message: "اسم القسم مطلوب." });
  const categories = readCategories();
  if (categories.some(category => category.name === name)) return res.status(409).json({ success: false, message: "القسم موجود بالفعل." });
  const category = { name, slug: uniqueSlug(req.body.slug || name, categories), description: description || "اختيارات عملية للاستخدام اليومي." };
  categories.push(category);
  writeJson(categoriesFile, categories);
  res.status(201).json({ success: true, category: publicCategory(category, readProducts()) });
});

router.put("/categories/:slug", requireAdminAuth, (req, res) => {
  const categories = readCategories();
  const index = categories.findIndex(category => category.slug === req.params.slug);
  if (index < 0) return res.status(404).json({ success: false, message: "القسم غير موجود." });
  const current = categories[index];
  const name = cleanText(req.body.name, 80);
  if (!name) return res.status(400).json({ success: false, message: "اسم القسم مطلوب." });
  if (categories.some((category, i) => i !== index && category.name === name)) return res.status(409).json({ success: false, message: "اسم القسم مستخدم بالفعل." });
  const next = { ...current, name, description: cleanText(req.body.description, 180) || current.description };
  if (req.body.slug && req.body.slug !== current.slug) next.slug = uniqueSlug(req.body.slug, categories, current.slug);
  categories[index] = next;
  const products = readProducts();
  if (current.name !== next.name) products.forEach(product => { if (product.category === current.name) product.category = next.name; });
  writeJson(categoriesFile, categories);
  if (current.name !== next.name) writeJson(productsFile, products);
  res.json({ success: true, category: publicCategory(next, products) });
});

router.delete("/categories/:slug", requireAdminAuth, (req, res) => {
  const categories = readCategories();
  const category = categories.find(item => item.slug === req.params.slug);
  if (!category) return res.status(404).json({ success: false, message: "القسم غير موجود." });
  const products = readProducts();
  const count = products.filter(product => product.category === category.name).length;
  if (count) return res.status(409).json({ success: false, message: `لا يمكن حذف القسم قبل نقل أو حذف ${count} منتج.` });
  writeJson(categoriesFile, categories.filter(item => item.slug !== category.slug));
  res.json({ success: true });
});

function validateProduct(body, categories, currentId = null) {
  const name = cleanText(body.name, 120);
  const category = cleanText(body.category, 80);
  const price = toPrice(body.price);
  const oldPrice = body.oldPrice === "" || body.oldPrice == null ? null : toPrice(body.oldPrice);
  if (!name || !category || price === null) return { error: "الاسم والقسم والسعر حقول مطلوبة." };
  if (!categories.some(item => item.name === category)) return { error: "اختر قسمًا موجودًا." };
  if (oldPrice !== null && (oldPrice === null || oldPrice < price)) return { error: "السعر القديم يجب أن يكون أكبر من السعر الحالي." };
  return {
    value: {
      id: currentId,
      name,
      category,
      price,
      ...(oldPrice !== null ? { oldPrice } : {}),
      image: cleanText(body.image, 500) || "/assets/products/accessories.jpg",
      ...(cleanText(body.badge, 50) ? { badge: cleanText(body.badge, 50) } : {}),
      description: cleanText(body.description, 220) || "اختيار عملي للاستخدام اليومي."
    }
  };
}

router.post("/products", requireAdminAuth, (req, res) => {
  const products = readProducts();
  const result = validateProduct(req.body, readCategories(), null);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  result.value.id = nextId(products);
  products.push(result.value);
  writeJson(productsFile, products);
  res.status(201).json({ success: true, product: result.value });
});

router.put("/products/:id", requireAdminAuth, (req, res) => {
  const products = readProducts();
  const index = products.findIndex(product => product.id === Number(req.params.id));
  if (index < 0) return res.status(404).json({ success: false, message: "المنتج غير موجود." });
  const result = validateProduct(req.body, readCategories(), products[index].id);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  products[index] = result.value;
  writeJson(productsFile, products);
  res.json({ success: true, product: result.value });
});

router.delete("/products/:id", requireAdminAuth, (req, res) => {
  const products = readProducts();
  const id = Number(req.params.id);
  if (!products.some(product => product.id === id)) return res.status(404).json({ success: false, message: "المنتج غير موجود." });
  writeJson(productsFile, products.filter(product => product.id !== id));
  res.json({ success: true });
});

router.requireAdminPageAuth = requireAdminPageAuth;
module.exports = router;
