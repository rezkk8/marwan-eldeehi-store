const express = require("express");
const fs = require("fs");
const path = require("path");
const router = express.Router();
const file = path.join(__dirname, "..", "data", "products.json");

function readProducts() {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// GET /api/products?category=جرابات&search=جراب
router.get("/", (req, res) => {
  let products = readProducts();
  const { category, search, sort } = req.query;
  if (category && category !== "الكل") products = products.filter(p => p.category === category);
  if (search) {
    const q = String(search).trim().toLowerCase();
    products = products.filter(p => `${p.name} ${p.category} ${p.description || ""}`.toLowerCase().includes(q));
  }
  if (sort === "low") products.sort((a,b) => a.price-b.price);
  if (sort === "high") products.sort((a,b) => b.price-a.price);
  res.json({ success: true, count: products.length, products });
});

router.get("/:id", (req, res) => {
  const product = readProducts().find(p => p.id === Number(req.params.id));
  if (!product) return res.status(404).json({ success:false, message:"المنتج غير موجود" });
  res.json({ success:true, product });
});

module.exports = router;
