const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const categoriesFile = path.join(__dirname, "..", "data", "categories.json");
const productsFile = path.join(__dirname, "..", "data", "products.json");

router.get("/", (req, res) => {
  const categories = JSON.parse(fs.readFileSync(categoriesFile, "utf8"));
  const products = JSON.parse(fs.readFileSync(productsFile, "utf8"));
  res.json({ success: true, categories: categories.map(category => ({ ...category, count: products.filter(product => product.category === category.name).length })) });
});

module.exports = router;
