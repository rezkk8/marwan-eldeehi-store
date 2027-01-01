const express = require("express");
const path = require("path");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const app = express();
// Keep this store isolated from the other local sites that use port 3000.
const PORT = process.env.PORT || 3010;
const HOST = process.env.HOST || "0.0.0.0";

app.use(helmet({ contentSecurityPolicy:false }));
app.disable("x-powered-by");
app.use(morgan("dev"));
app.use(express.json({ limit:"100kb" }));
app.use(express.urlencoded({ extended:false, limit:"100kb" }));
app.use("/api/", rateLimit({ windowMs:15*60*1000, max:150, standardHeaders:true, legacyHeaders:false }));

app.get("/api/health", (req,res) => res.json({ success:true, message:"Marwan El-Deehi API is running" }));
app.use("/api/products", require("./routes/products"));
app.use("/api/categories", require("./routes/categories"));
const adminRouter = require("./routes/admin");
app.use("/api/admin", adminRouter);
app.use("/api/orders", require("./routes/orders"));
app.get("/policies", (req,res) => res.sendFile(path.join(__dirname,"public","policies.html")));
app.get("/admin/login", (req,res) => res.sendFile(path.join(__dirname,"public","admin-login.html")));
app.get("/admin", adminRouter.requireAdminPageAuth, (req,res) => res.redirect("/admin/products"));
app.get("/admin/products", adminRouter.requireAdminPageAuth, (req,res) => res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("/admin.html", adminRouter.requireAdminPageAuth, (req,res) => res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("/category/:slug", (req,res) => res.sendFile(path.join(__dirname,"public","category.html")));

app.use(express.static(path.join(__dirname, "public")));

app.get("*", (req,res) => res.sendFile(path.join(__dirname,"public","index.html")));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success:false, message:"حدث خطأ في الخادم." });
});

app.listen(PORT, HOST, () => console.log(`MARWAN EL-DEEHI running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`));
