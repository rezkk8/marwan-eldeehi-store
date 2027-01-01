const state = { categories: [], products: [], selectedCategory: "الكل", editingProductId: null, editingCategorySlug: null };
const $ = id => document.getElementById(id);
const money = value => `${Number(value || 0).toLocaleString("en-US")} ج.م`;
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[char]));

function redirectToLogin() {
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.replace(`/admin/login?next=${encodeURIComponent(next)}`);
}
async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) { redirectToLogin(); throw new Error("انتهت جلسة الإدارة."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || "تعذر تنفيذ العملية.");
  return data;
}
function toast(message, error = false) {
  const el = $("adminToast"); el.textContent = message; el.style.background = error ? "#b42318" : "#0b50bd"; el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 2200);
}
function setMessage(message = "") { $("adminMessage").textContent = message; }
function selectedProducts() {
  const q = $("adminSearch").value.trim().toLowerCase();
  return state.products.filter(product => {
    const categoryMatch = state.selectedCategory === "الكل" || product.category === state.selectedCategory;
    const text = `${product.name} ${product.category} ${product.description || ""}`.toLowerCase();
    return categoryMatch && (!q || text.includes(q));
  });
}
function renderStats() {
  $("statProducts").textContent = state.products.length;
  $("statCategories").textContent = state.categories.length;
  $("statVisible").textContent = selectedProducts().length;
  $("allCount").textContent = state.products.length;
}
function renderCategories() {
  $("adminCategories").innerHTML = state.categories.map(category => `<div class="admin-category-row">
    <button class="category-filter${state.selectedCategory === category.name ? " active" : ""}" type="button" data-category="${escapeHtml(category.name)}"><span>${escapeHtml(category.name)}</span><b>${category.count || 0}</b></button>
    <div class="admin-category-actions"><button class="mini-btn" type="button" data-edit-category="${escapeHtml(category.slug)}" aria-label="تعديل ${escapeHtml(category.name)}">✎</button><button class="mini-btn" type="button" data-delete-category="${escapeHtml(category.slug)}" aria-label="حذف ${escapeHtml(category.name)}">×</button></div>
  </div>`).join("") || '<p class="empty-admin">لا توجد أقسام بعد.</p>';
  document.querySelector('[data-category="الكل"]').classList.toggle("active", state.selectedCategory === "الكل");
}
function renderProducts() {
  const category = state.categories.find(item => item.name === state.selectedCategory);
  $("currentCategoryTitle").textContent = state.selectedCategory === "الكل" ? "كل المنتجات" : state.selectedCategory;
  $("currentCategoryDescription").textContent = category?.description || "تحكم في أسماء المنتجات وأسعارها وصورها من مكان واحد.";
  const products = selectedProducts();
  $("adminProducts").innerHTML = products.length ? products.map(product => `<article class="admin-product-card">
    <div class="admin-product-image"><img src="${escapeHtml(product.image || "/assets/products/accessories.jpg")}" alt="${escapeHtml(product.name)}" loading="lazy"></div>
    <div class="admin-product-body"><h3>${escapeHtml(product.name)}</h3><div class="admin-product-meta">${escapeHtml(product.category)} · ${escapeHtml(product.description || "بدون وصف")}</div><div class="admin-product-price">${money(product.price)}${product.oldPrice ? ` <del>${money(product.oldPrice)}</del>` : ""}</div>${product.badge ? `<span class="admin-product-badge">${escapeHtml(product.badge)}</span>` : ""}<div class="admin-product-actions"><button class="edit-product" type="button" data-edit-product="${product.id}">تعديل</button><button class="delete-product" type="button" data-delete-product="${product.id}">حذف</button></div></div>
  </article>`).join("") : '<p class="empty-admin">لا توجد منتجات مطابقة لهذا الاختيار.</p>';
  renderStats();
}
async function loadData() {
  setMessage("");
  try {
    const [categories, products] = await Promise.all([api("/api/admin/categories"), api("/api/admin/products")]);
    state.categories = categories.categories; state.products = products.products;
    if (state.selectedCategory !== "الكل" && !state.categories.some(item => item.name === state.selectedCategory)) state.selectedCategory = "الكل";
    renderCategories(); renderProducts();
  } catch (error) { setMessage(error.message); toast(error.message, true); }
}
function openModal(id) { $(id).style.display = "block"; $(id).setAttribute("aria-hidden", "false"); }
function closeModal(id) { $(id).style.display = "none"; $(id).setAttribute("aria-hidden", "true"); }
function fillCategoryOptions(selected = "") { $("productCategory").innerHTML = state.categories.map(item => `<option value="${escapeHtml(item.name)}"${item.name === selected ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join(""); }
function openProduct(product = null) {
  state.editingProductId = product?.id || null; $("productModalTitle").textContent = product ? "تعديل منتج" : "إضافة منتج"; const selectedCategory = product?.category || (state.selectedCategory !== "الكل" ? state.selectedCategory : state.categories[0]?.name || ""); fillCategoryOptions(selectedCategory);
  $("productName").value = product?.name || ""; $("productPrice").value = product?.price ?? ""; $("productOldPrice").value = product?.oldPrice ?? ""; $("productBadge").value = product?.badge || ""; $("productImage").value = product?.image || "/assets/products/accessories.jpg"; $("productImagePreview").src = product?.image || "/assets/products/accessories.jpg"; $("productImageFile").value = ""; $("selectedImageName").textContent = "لم يتم اختيار صورة جديدة"; $("productDescription").value = product?.description || ""; openModal("productModal");
}
function openCategory(category = null) {
  state.editingCategorySlug = category?.slug || null; $("categoryModalTitle").textContent = category ? "تعديل قسم" : "إضافة قسم"; $("categoryName").value = category?.name || ""; $("categorySlug").value = category?.slug || ""; $("categoryDescription").value = category?.description || ""; openModal("categoryModal");
}
function productFromForm() { return { name: $("productName").value, category: $("productCategory").value, price: $("productPrice").value, oldPrice: $("productOldPrice").value, badge: $("productBadge").value, image: $("productImage").value, description: $("productDescription").value }; }
function categoryFromForm() { return { name: $("categoryName").value, slug: $("categorySlug").value, description: $("categoryDescription").value }; }
async function openCredentials() {
  try {
    const session = await api("/api/admin/session");
    $("credentialsUsername").value = session.username || "";
    $("currentPassword").value = "";
    $("newPassword").value = "";
    $("passwordConfirmation").value = "";
    $("credentialsMessage").textContent = "";
    openModal("credentialsModal");
  } catch (error) { toast(error.message, true); }
}
async function uploadProductImage(file) {
  const formData = new FormData(); formData.append("image", file);
  const res = await fetch("/api/admin/upload", { method:"POST", body:formData });
  if (res.status === 401) { redirectToLogin(); throw new Error("انتهت جلسة الإدارة."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || "تعذر رفع الصورة.");
  return data.image;
}

document.addEventListener("click", async event => {
  const categoryButton = event.target.closest("[data-category]");
  if (categoryButton) { state.selectedCategory = categoryButton.dataset.category; renderCategories(); renderProducts(); return; }
  const editProduct = event.target.closest("[data-edit-product]");
  if (editProduct) { openProduct(state.products.find(product => product.id === Number(editProduct.dataset.editProduct))); return; }
  const deleteProduct = event.target.closest("[data-delete-product]");
  if (deleteProduct && confirm("هل تريد حذف هذا المنتج نهائيًا؟")) { try { await api(`/api/admin/products/${deleteProduct.dataset.deleteProduct}`, { method:"DELETE" }); toast("تم حذف المنتج"); await loadData(); } catch (error) { toast(error.message, true); } return; }
  const editCategory = event.target.closest("[data-edit-category]");
  if (editCategory) { openCategory(state.categories.find(category => category.slug === editCategory.dataset.editCategory)); return; }
  const deleteCategory = event.target.closest("[data-delete-category]");
  if (deleteCategory && confirm("هل تريد حذف هذا القسم؟ يجب أن يكون فارغًا أولًا.")) { try { await api(`/api/admin/categories/${encodeURIComponent(deleteCategory.dataset.deleteCategory)}`, { method:"DELETE" }); toast("تم حذف القسم"); state.selectedCategory = "الكل"; await loadData(); } catch (error) { toast(error.message, true); } }
  const close = event.target.closest("[data-close]"); if (close) closeModal(close.dataset.close);
});

$("addProductBtn").addEventListener("click", () => openProduct());
$("addCategoryBtn").addEventListener("click", () => openCategory());
$("credentialsBtn").addEventListener("click", openCredentials);
$("refreshBtn").addEventListener("click", loadData);
$("adminSearch").addEventListener("input", renderProducts);
$("productForm").addEventListener("submit", async event => { event.preventDefault(); try { const id = state.editingProductId; const selectedFile = $("productImageFile").files[0]; const product = productFromForm(); if (selectedFile) product.image = await uploadProductImage(selectedFile); await api(id ? `/api/admin/products/${id}` : "/api/admin/products", { method:id ? "PUT" : "POST", body:JSON.stringify(product) }); closeModal("productModal"); toast(id ? "تم تعديل المنتج" : "تمت إضافة المنتج"); await loadData(); } catch (error) { toast(error.message, true); } });
$("categoryForm").addEventListener("submit", async event => { event.preventDefault(); try { const slug = state.editingCategorySlug; await api(slug ? `/api/admin/categories/${encodeURIComponent(slug)}` : "/api/admin/categories", { method:slug ? "PUT" : "POST", body:JSON.stringify(categoryFromForm()) }); closeModal("categoryModal"); toast(slug ? "تم تعديل القسم" : "تمت إضافة القسم"); await loadData(); } catch (error) { toast(error.message, true); } });
$("credentialsForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("credentialsMessage").textContent = "";
  try {
    await api("/api/admin/credentials", {
      method: "PUT",
      body: JSON.stringify({
        username: $("credentialsUsername").value,
        currentPassword: $("currentPassword").value,
        newPassword: $("newPassword").value,
        passwordConfirmation: $("passwordConfirmation").value
      })
    });
    closeModal("credentialsModal");
    toast("تم تحديث بيانات الدخول");
  } catch (error) {
    $("credentialsMessage").textContent = error.message;
  }
});
document.querySelectorAll(".admin-modal").forEach(modal => modal.addEventListener("click", event => { if (event.target === modal) closeModal(modal.id); }));
document.addEventListener("keydown", event => { if (event.key === "Escape") document.querySelectorAll(".admin-modal").forEach(modal => closeModal(modal.id)); });
$("productImageFile").addEventListener("change", event => { const file = event.target.files[0]; if (!file) return; $("selectedImageName").textContent = file.name; $("productImagePreview").src = URL.createObjectURL(file); });
$("logoutBtn").addEventListener("click", async () => { try { await fetch("/api/admin/logout", { method:"POST" }); } finally { window.location.replace("/admin/login"); } });
loadData();
