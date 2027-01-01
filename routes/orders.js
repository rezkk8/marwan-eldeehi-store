const express = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const router = express.Router();
const productsFile = path.join(__dirname, "..", "data", "products.json");
const ordersFile = path.join(__dirname, "..", "data", "orders.json");

function read(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return []; }
}
function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}
function normalizePhone(value) {
  return String(value || "").trim().replace(/[\s()-]/g, "");
}

// POST /api/orders
router.post("/", (req, res) => {
  const { customer, items } = req.body || {};
  if (!customer || !customer.name || !customer.phone || !customer.address) {
    return res.status(400).json({ success:false, message:"يرجى إدخال الاسم ورقم الهاتف والعنوان." });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success:false, message:"السلة فارغة." });
  }
  const name = String(customer.name).trim();
  const phone = normalizePhone(customer.phone);
  const address = String(customer.address).trim();
  const notes = String(customer.notes || "").trim();
  if (name.length > 100 || phone.length > 30 || address.length > 300 || notes.length > 500) {
    return res.status(400).json({ success:false, message:"بعض البيانات أطول من المسموح." });
  }
  if (!/^\+?\d{10,15}$/.test(phone)) {
    return res.status(400).json({ success:false, message:"يرجى إدخال رقم هاتف صحيح." });
  }

  const products = read(productsFile);
  const orderItems = [];
  for (const item of items) {
    const product = products.find(p => p.id === Number(item.productId));
    const quantity = Number(item.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return res.status(400).json({ success:false, message:"يوجد منتج أو كمية غير صحيحة." });
    }
    orderItems.push({ productId:product.id, name:product.name, price:product.price, quantity, lineTotal:product.price*quantity });
  }
  const total = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const orders = read(ordersFile);
  const order = {
    id: randomUUID(), createdAt:new Date().toISOString(),
    customer:{ name, phone, address, notes },
    items:orderItems, total, status:"جديد"
  };
  orders.unshift(order);
  write(ordersFile, orders);
  res.status(201).json({ success:true, message:"تم تسجيل طلبك بنجاح.", order:{ id:order.id, total:order.total } });
});

// POST /api/orders/track
router.post("/track", (req, res) => {
  const orderId = String(req.body?.orderId || "").trim();
  const phone = normalizePhone(req.body?.phone);
  if (!orderId || !/^\+?\d{10,15}$/.test(phone)) {
    return res.status(400).json({ success:false, message:"أدخل رقم الطلب ورقم الهاتف بشكل صحيح." });
  }
  const order = read(ordersFile).find(item => item.id === orderId && normalizePhone(item.customer?.phone) === phone);
  if (!order) {
    return res.status(404).json({ success:false, message:"لم نعثر على طلب مطابق. راجع البيانات وحاول مرة أخرى." });
  }
  res.json({
    success:true,
    order:{
      id:order.id,
      createdAt:order.createdAt,
      status:order.status,
      total:order.total,
      itemCount:order.items.reduce((sum, item) => sum + item.quantity, 0)
    }
  });
});

module.exports = router;
