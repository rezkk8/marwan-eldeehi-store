const SESSION_COOKIE = "marwan_admin_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const DEFAULT_USERNAME = "admin";

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra }
});

const text = value => String(value ?? "").trim();
const clean = (value, max = 300) => text(value).slice(0, max);
const number = value => {
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};
const price = value => {
  const result = number(value);
  return result !== null && result >= 0 ? Math.round(result * 100) / 100 : null;
};
const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode64url = value => {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(value).length + 3) % 4);
  const raw = atob(normalized);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
};
const bytes = value => new TextEncoder().encode(String(value));

function parseCookies(header = "") {
  return header.split(";").reduce((result, part) => {
    const index = part.indexOf("=");
    if (index < 0) return result;
    result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
    return result;
  }, {});
}

async function hmac(secret, value, operation = "sign") {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, [operation]);
  return operation === "sign"
    ? crypto.subtle.sign("HMAC", key, bytes(value))
    : crypto.subtle.verify("HMAC", key, decode64url(value.signature), bytes(value.payload));
}

async function hashPassword(password, salt) {
  const baseKey = await crypto.subtle.importKey("raw", bytes(password), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: decode64url(salt), iterations: 120000, hash: "SHA-256" }, baseKey, 256);
  return base64url(hash);
}

async function credentials(env) {
  let row = await env.DB.prepare("SELECT id, username, salt, password_hash, updated_at FROM admin_credentials WHERE id = 1").first();
  if (row) return row;
  const salt = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(env.ADMIN_PASSWORD || crypto.randomUUID(), salt);
  const username = clean(env.ADMIN_USERNAME || DEFAULT_USERNAME, 120) || DEFAULT_USERNAME;
  const updatedAt = new Date().toISOString();
  await env.DB.prepare("INSERT INTO admin_credentials (id, username, salt, password_hash, updated_at) VALUES (1, ?, ?, ?, ?)")
    .bind(username, salt, passwordHash, updatedAt).run();
  return { id: 1, username, salt, password_hash: passwordHash, updated_at: updatedAt };
}

async function createSession(env, user) {
  const payload = base64url(bytes(JSON.stringify({ u: user.username, v: user.updated_at, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS })));
  const signature = base64url(await hmac(env.ADMIN_SESSION_SECRET || "change-this-before-production", payload));
  return `${payload}.${signature}`;
}

async function sessionUser(request, env) {
  const token = parseCookies(request.headers.get("Cookie") || "")[SESSION_COOKIE];
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  try {
    const valid = await hmac(env.ADMIN_SESSION_SECRET || "change-this-before-production", { payload, signature }, "verify");
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(decode64url(payload)));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    const user = await credentials(env);
    return data.u === user.username && data.v === user.updated_at ? user : null;
  } catch {
    return null;
  }
}

function setSessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Max-Age=${Math.max(0, maxAge)}; HttpOnly; SameSite=Lax; Path=/; Secure`;
}

async function requireAdmin(request, env) {
  return sessionUser(request, env);
}

function slugify(value) {
  return clean(value, 80).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-+|-+$/g, "") || `section-${Date.now()}`;
}

async function uniqueSlug(env, value, ignored = "") {
  const base = slugify(value);
  let slug = base;
  let counter = 2;
  while (true) {
    const row = await env.DB.prepare("SELECT slug FROM categories WHERE slug = ?").bind(slug).first();
    if (!row || slug === ignored) return slug;
    slug = `${base}-${counter++}`;
  }
}

function productRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: row.price,
    ...(row.old_price !== null && row.old_price !== undefined ? { oldPrice: row.old_price } : {}),
    image: row.image,
    ...(row.badge ? { badge: row.badge } : {}),
    description: row.description || ""
  };
}

function categoryRow(row) {
  return { name: row.name, slug: row.slug, description: row.description || "", count: Number(row.count || 0) };
}

async function categories(env) {
  const result = await env.DB.prepare(`
    SELECT c.name, c.slug, c.description, COUNT(p.id) AS count
    FROM categories c LEFT JOIN products p ON p.category = c.name
    GROUP BY c.name, c.slug, c.description ORDER BY c.rowid ASC
  `).all();
  return (result.results || []).map(categoryRow);
}

async function products(env, url, admin = false) {
  const result = await env.DB.prepare("SELECT id, name, category, price, old_price, image, badge, description FROM products ORDER BY id DESC").all();
  let list = (result.results || []).map(productRow);
  const category = url.searchParams.get("category");
  const search = clean(url.searchParams.get("search"), 100).toLowerCase();
  if (category && category !== "الكل") list = list.filter(item => item.category === category);
  if (search) list = list.filter(item => `${item.name} ${item.category} ${item.description}`.toLowerCase().includes(search));
  if (url.searchParams.get("sort") === "low") list.sort((a, b) => a.price - b.price);
  if (url.searchParams.get("sort") === "high") list.sort((a, b) => b.price - a.price);
  return admin ? list : list;
}

function validateProduct(body, categoryList, id = null) {
  const name = clean(body.name, 120);
  const category = clean(body.category, 80);
  const currentPrice = price(body.price);
  const oldPrice = body.oldPrice === "" || body.oldPrice == null ? null : price(body.oldPrice);
  if (!name || !category || currentPrice === null) return { error: "الاسم والقسم والسعر حقول مطلوبة." };
  if (!categoryList.some(item => item.name === category)) return { error: "اختر قسمًا موجودًا." };
  if (oldPrice !== null && oldPrice < currentPrice) return { error: "السعر القديم يجب أن يكون أكبر من السعر الحالي." };
  return { value: { id, name, category, price: currentPrice, oldPrice, image: clean(body.image, 500) || "/assets/products/accessories.jpg", badge: clean(body.badge, 50) || null, description: clean(body.description, 220) || "اختيار عملي للاستخدام اليومي." } };
}

async function handleOrder(request, env) {
  const body = await request.json().catch(() => ({}));
  const customer = body.customer || {};
  const items = body.items;
  if (!customer.name || !customer.phone || !customer.address) return json({ success: false, message: "يرجى إدخال الاسم ورقم الهاتف والعنوان." }, 400);
  if (!Array.isArray(items) || !items.length) return json({ success: false, message: "السلة فارغة." }, 400);
  const name = clean(customer.name, 100);
  const phone = text(customer.phone).replace(/[\s()-]/g, "");
  const address = clean(customer.address, 300);
  const notes = clean(customer.notes, 500);
  if (!/^\+?\d{10,15}$/.test(phone)) return json({ success: false, message: "يرجى إدخال رقم هاتف صحيح." }, 400);
  const all = await products(env, new URL(request.url));
  const orderItems = [];
  for (const item of items) {
    const found = all.find(product => product.id === Number(item.productId));
    const quantity = Number(item.quantity);
    if (!found || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) return json({ success: false, message: "يوجد منتج أو كمية غير صحيحة." }, 400);
    orderItems.push({ productId: found.id, name: found.name, price: found.price, quantity, lineTotal: found.price * quantity });
  }
  const total = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const statements = [env.DB.prepare("INSERT INTO orders (id, created_at, customer_name, customer_phone, customer_address, notes, total, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, createdAt, name, phone, address, notes, total, "جديد")];
  for (const item of orderItems) statements.push(env.DB.prepare("INSERT INTO order_items (order_id, product_id, name, price, quantity, line_total) VALUES (?, ?, ?, ?, ?, ?)").bind(id, item.productId, item.name, item.price, item.quantity, item.lineTotal));
  await env.DB.batch(statements);
  return json({ success: true, message: "تم تسجيل طلبك بنجاح.", order: { id, total } }, 201);
}

async function handleTrack(request, env) {
  const body = await request.json().catch(() => ({}));
  const orderId = clean(body.orderId, 100);
  const phone = text(body.phone).replace(/[\s()-]/g, "");
  if (!orderId || !/^\+?\d{10,15}$/.test(phone)) return json({ success: false, message: "أدخل رقم الطلب ورقم الهاتف بشكل صحيح." }, 400);
  const row = await env.DB.prepare("SELECT id, created_at, status, total FROM orders WHERE id = ? AND customer_phone = ?").bind(orderId, phone).first();
  if (!row) return json({ success: false, message: "لم نعثر على طلب مطابق. راجع البيانات وحاول مرة أخرى." }, 404);
  const count = await env.DB.prepare("SELECT COALESCE(SUM(quantity), 0) AS count FROM order_items WHERE order_id = ?").bind(orderId).first();
  return json({ success: true, order: { id: row.id, createdAt: row.created_at, status: row.status, total: row.total, itemCount: Number(count?.count || 0) } });
}

async function adminCategories(request, env, method, slug) {
  const list = await categories(env);
  if (method === "GET") return json({ success: true, categories: list });
  if (method === "POST") {
    const body = await request.json().catch(() => ({}));
    const name = clean(body.name, 80);
    const description = clean(body.description, 180) || "اختيارات عملية للاستخدام اليومي.";
    if (!name) return json({ success: false, message: "اسم القسم مطلوب." }, 400);
    if (list.some(item => item.name === name)) return json({ success: false, message: "القسم موجود بالفعل." }, 409);
    const newSlug = await uniqueSlug(env, body.slug || name);
    await env.DB.prepare("INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)").bind(name, newSlug, description).run();
    return json({ success: true, category: { name, slug: newSlug, description, count: 0 } }, 201);
  }
  if (!slug) return json({ success: false, message: "القسم غير موجود." }, 404);
  const current = await env.DB.prepare("SELECT name, slug, description FROM categories WHERE slug = ?").bind(slug).first();
  if (!current) return json({ success: false, message: "القسم غير موجود." }, 404);
  if (method === "DELETE") {
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM products WHERE category = ?").bind(current.name).first();
    if (Number(count?.count || 0)) return json({ success: false, message: `لا يمكن حذف القسم قبل نقل أو حذف ${count.count} منتج.` }, 409);
    await env.DB.prepare("DELETE FROM categories WHERE slug = ?").bind(slug).run();
    return json({ success: true });
  }
  if (method === "PUT") {
    const body = await request.json().catch(() => ({}));
    const name = clean(body.name, 80);
    if (!name) return json({ success: false, message: "اسم القسم مطلوب." }, 400);
    if (list.some(item => item.name === name && item.slug !== slug)) return json({ success: false, message: "اسم القسم مستخدم بالفعل." }, 409);
    const nextSlug = body.slug && body.slug !== current.slug ? await uniqueSlug(env, body.slug, current.slug) : current.slug;
    const description = clean(body.description, 180) || current.description;
    const statements = [env.DB.prepare("UPDATE categories SET name = ?, slug = ?, description = ? WHERE slug = ?").bind(name, nextSlug, description, slug)];
    if (name !== current.name) statements.push(env.DB.prepare("UPDATE products SET category = ? WHERE category = ?").bind(name, current.name));
    await env.DB.batch(statements);
    const updated = await env.DB.prepare("SELECT c.name, c.slug, c.description, COUNT(p.id) AS count FROM categories c LEFT JOIN products p ON p.category = c.name WHERE c.slug = ? GROUP BY c.name, c.slug, c.description").bind(nextSlug).first();
    return json({ success: true, category: categoryRow(updated) });
  }
  return json({ success: false, message: "الطريقة غير مدعومة." }, 405);
}

async function adminProducts(request, env, method, id) {
  if (method === "GET") return json({ success: true, count: (await products(env, new URL(request.url))).length, products: await products(env, new URL(request.url), true) });
  const categoryList = await categories(env);
  if (method === "POST" || method === "PUT") {
    const body = await request.json().catch(() => ({}));
    const current = id ? await env.DB.prepare("SELECT id FROM products WHERE id = ?").bind(Number(id)).first() : null;
    if (id && !current) return json({ success: false, message: "المنتج غير موجود." }, 404);
    const result = validateProduct(body, categoryList, current?.id || null);
    if (result.error) return json({ success: false, message: result.error }, 400);
    const item = result.value;
    if (method === "POST") {
      const inserted = await env.DB.prepare("INSERT INTO products (name, category, price, old_price, image, badge, description) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id").bind(item.name, item.category, item.price, item.oldPrice, item.image, item.badge, item.description).first();
      item.id = inserted.id;
    } else {
      await env.DB.prepare("UPDATE products SET name = ?, category = ?, price = ?, old_price = ?, image = ?, badge = ?, description = ? WHERE id = ?").bind(item.name, item.category, item.price, item.oldPrice, item.image, item.badge, item.description, item.id).run();
    }
    return json({ success: true, product: item }, method === "POST" ? 201 : 200);
  }
  if (method === "DELETE") {
    const found = await env.DB.prepare("SELECT id FROM products WHERE id = ?").bind(Number(id)).first();
    if (!found) return json({ success: false, message: "المنتج غير موجود." }, 404);
    await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(Number(id)).run();
    return json({ success: true });
  }
  return json({ success: false, message: "الطريقة غير مدعومة." }, 405);
}

async function upload(request, env) {
  const form = await request.formData();
  const file = form.get("image");
  if (!(file instanceof File)) return json({ success: false, message: "اختر صورة من الجهاز أولًا." }, 400);
  if (file.size > 6 * 1024 * 1024 || !/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) return json({ success: false, message: "صيغة الصورة غير مدعومة أو حجمها أكبر من 6 ميجابايت." }, 400);
  const extension = (file.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const key = `products/product-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  await env.PRODUCT_IMAGES.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
  return json({ success: true, image: `/api/images/${key}`, filename: key }, 201);
}

async function api(request, env, url) {
  const path = url.pathname;
  const method = request.method.toUpperCase();
  if (path === "/api/health" && method === "GET") return json({ success: true, message: "Marwan El-Deehi API is running", platform: "Cloudflare Workers" });
  if (path === "/api/products" && method === "GET") { const list = await products(env, url); return json({ success: true, count: list.length, products: list }); }
  if (path.startsWith("/api/products/") && method === "GET") {
    const row = await env.DB.prepare("SELECT id, name, category, price, old_price, image, badge, description FROM products WHERE id = ?").bind(Number(path.split("/").pop())).first();
    return row ? json({ success: true, product: productRow(row) }) : json({ success: false, message: "المنتج غير موجود" }, 404);
  }
  if (path === "/api/categories" && method === "GET") return json({ success: true, categories: await categories(env) });
  if (path === "/api/orders" && method === "POST") return handleOrder(request, env);
  if (path === "/api/orders/track" && method === "POST") return handleTrack(request, env);
  if (path === "/api/images/" || path.startsWith("/api/images/")) {
    const object = await env.PRODUCT_IMAGES.get(decodeURIComponent(path.slice("/api/images/".length)));
    if (!object) return new Response("Not found", { status: 404 });
    return new Response(object.body, { headers: { "Content-Type": object.httpMetadata?.contentType || "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable" } });
  }
  if (!path.startsWith("/api/admin")) return json({ success: false, message: "المسار غير موجود." }, 404);
  const user = await requireAdmin(request, env);
  if (path === "/api/admin/login" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const current = await credentials(env);
    const passwordHash = await hashPassword(String(body.password || ""), current.salt);
    if (clean(body.username, 120) !== current.username || passwordHash !== current.password_hash) return json({ success: false, message: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
    return json({ success: true, username: current.username }, 200, { "Set-Cookie": setSessionCookie(await createSession(env, current)) });
  }
  if (path === "/api/admin/logout" && method === "POST") return json({ success: true }, 200, { "Set-Cookie": setSessionCookie("", 0) });
  if (!user) return json({ success: false, message: "سجّل الدخول إلى لوحة الإدارة أولًا." }, 401);
  if (path === "/api/admin/session" && method === "GET") return json({ success: true, username: user.username });
  if (path === "/api/admin/credentials" && method === "PUT") {
    const body = await request.json().catch(() => ({}));
    const currentPassword = await hashPassword(String(body.currentPassword || ""), user.salt);
    const username = clean(body.username, 120);
    const newPassword = String(body.newPassword || "");
    if (currentPassword !== user.password_hash) return json({ success: false, message: "كلمة المرور الحالية غير صحيحة." }, 401);
    if (!username) return json({ success: false, message: "اسم المستخدم مطلوب." }, 400);
    if (newPassword && newPassword.length < 8) return json({ success: false, message: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل." }, 400);
    if (newPassword && newPassword !== String(body.passwordConfirmation || "")) return json({ success: false, message: "تأكيد كلمة المرور غير مطابق." }, 400);
    const salt = newPassword ? base64url(crypto.getRandomValues(new Uint8Array(16))) : user.salt;
    const passwordHash = newPassword ? await hashPassword(newPassword, salt) : user.password_hash;
    const updatedAt = new Date().toISOString();
    await env.DB.prepare("UPDATE admin_credentials SET username = ?, salt = ?, password_hash = ?, updated_at = ? WHERE id = 1").bind(username, salt, passwordHash, updatedAt).run();
    const next = { username, salt, password_hash: passwordHash, updated_at: updatedAt };
    return json({ success: true, username, message: "تم تحديث بيانات الدخول." }, 200, { "Set-Cookie": setSessionCookie(await createSession(env, next)) });
  }
  if (path === "/api/admin/upload" && method === "POST") return upload(request, env);
  if (path === "/api/admin/categories") return adminCategories(request, env, method, null);
  if (path.startsWith("/api/admin/categories/")) return adminCategories(request, env, method, decodeURIComponent(path.slice("/api/admin/categories/".length)));
  if (path === "/api/admin/products") return adminProducts(request, env, method, null);
  if (path.startsWith("/api/admin/products/")) return adminProducts(request, env, method, path.slice("/api/admin/products/".length));
  return json({ success: false, message: "المسار غير موجود." }, 404);
}

async function asset(request, env, url) {
  let path = url.pathname;
  if (path === "/policies") path = "/policies.html";
  else if (path === "/admin/login") path = "/admin-login.html";
  else if (path === "/category" || path.startsWith("/category/")) path = "/category.html";
  else if (path === "/admin.html" || path === "/admin/products") {
    if (!(await sessionUser(request, env))) return Response.redirect(new URL(`/admin/login?next=${encodeURIComponent(url.pathname)}`, url), 302);
    path = "/admin.html";
  } else if (path === "/admin") {
    return Response.redirect(new URL((await sessionUser(request, env)) ? "/admin/products" : "/admin/login?next=%2Fadmin%2Fproducts", url), 302);
  } else if (!path.includes(".")) path = "/index.html";
  return env.ASSETS.fetch(new Request(new URL(path + url.search, url), request));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      return url.pathname.startsWith("/api/") ? await api(request, env, url) : await asset(request, env, url);
    } catch (error) {
      console.error(error);
      return json({ success: false, message: "حدث خطأ في الخادم." }, 500);
    }
  }
};
