const state = { products: [], category:"الكل", cart: loadCart(), favorites: loadFavorites() };
const money = n => Number(n).toLocaleString("en-US")+" ج.م";
const $ = id => document.getElementById(id);
const catalogSections = [
  { id:"cases", slug:"cases", title:"الجرابات", subtitle:"حماية وأناقة لموبايلك", category:"جرابات" },
  { id:"cables", slug:"cables", title:"كابلات", subtitle:"شحن أسرع وأداء يعتمد عليه", category:"كابلات" },
  { id:"headphones", slug:"headphones", title:"سماعات", subtitle:"صوت نقي وتجربة استثنائية", category:"هاند فري", match: p => p.name.includes("سماعة") },
  { id:"handsfree", slug:"handsfree", title:"هاند فري", subtitle:"اختيارات عملية للاستخدام اليومي", category:"هاند فري", match: p => p.name.includes("هاند فري") },
  { id:"chargers", slug:"chargers", title:"شواحن", subtitle:"طاقة آمنة وسرعة مناسبة", category:"شواحن" },
  { id:"watches", slug:"watches", title:"ساعات ذكية", subtitle:"تابع يومك بستايل عصري", category:"ساعات" }
];

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("marwan-cart") || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch { return {}; }
}
function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem("marwan-favorites") || "[]");
    return Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : [];
  } catch { return []; }
}

async function loadProducts() {
  try {
    const res = await fetch("/api/products");
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error("تعذر تحميل المنتجات");
    state.products = data.products;
    try {
      const categoriesRes = await fetch("/api/categories");
      const categoriesData = await categoriesRes.json();
      if (categoriesRes.ok && categoriesData.success) {
        const known = new Set(catalogSections.map(section => section.category));
        const categories = categoriesData.categories || [];
        renderCategoryTiles(categories);
        categories.forEach(category => {
          if (known.has(category.name)) return;
          catalogSections.push({ id: category.slug, slug: category.slug, title: category.name, subtitle: category.description || "اختيارات عملية للاستخدام اليومي", category: category.name, dynamic: true });
          known.add(category.name);
        });
      }
    } catch {}
    updateCart();
    renderProducts();
  } catch (err) {
    $("catalogSections").innerHTML = '<p class="empty-products">حصلت مشكلة في تحميل المنتجات. حدّث الصفحة وجرب تاني.</p>';
  }
}
function categoryImage(name) {
  if (name.includes("جراب")) return "/assets/products/case-featured.jpg";
  if (name.includes("شاحن")) return "/assets/products/charger-fast.jpg";
  if (name.includes("كابل")) return "/assets/products/cable-fast.jpg";
  if (name.includes("سماع") || name.includes("هاند")) return "/assets/products/headphones-white.jpg";
  if (name.includes("ساع")) return "/assets/products/watch-smart.jpg";
  return "/assets/products/accessories.jpg";
}
function renderCategoryTiles(categories) {
  const grid = $("categoriesGrid");
  if (!grid) return;
  const existing = new Set([...grid.querySelectorAll("a")].map(link => link.getAttribute("href")?.split("/").pop()));
  const dynamicTiles = categories.filter(category => !existing.has(category.slug)).map(category => `<a class="category dynamic-category" href="/category/${encodeURIComponent(category.slug)}"><img src="${categoryImage(category.name)}" alt=""><b>${escapeHtml(category.name)}</b><i class="category-arrow" aria-hidden="true">›</i></a>`).join("");
  if (dynamicTiles) grid.insertAdjacentHTML("beforeend", dynamicTiles);
}
function filteredProducts(section = null) {
  const q = (($("search").value || "")+" "+($("productSearch").value || "")).trim().toLowerCase();
  let list = state.products.filter(p => {
    const sectionMatch = !section || (section.match ? section.match(p) : p.category === section.category);
    const categoryMatch = state.category === "الكل" || p.category === state.category;
    return sectionMatch && categoryMatch && (!q || (p.name+" "+p.category+" "+(p.description || "")).toLowerCase().includes(q));
  });
  const sort = $("sort").value;
  if (sort==="low") list.sort((a,b)=>a.price-b.price);
  if (sort==="high") list.sort((a,b)=>b.price-a.price);
  return list;
}
function productCard(p) {
  const favorite = state.favorites.includes(p.id);
  const badgeClass = p.badge?.includes("عرض") ? "badge-red" : p.badge?.includes("مميز") ? "badge-purple" : p.badge?.includes("جديد") ? "badge-green" : "badge-blue";
  return `<article class="product"><div class="product-img"><button class="product-favorite${favorite ? " active" : ""}" type="button" data-favorite="${p.id}" aria-label="${favorite ? "إزالة" : "إضافة"} ${escapeHtml(p.name)} ${favorite ? "من" : "إلى"} المفضلة">${favorite ? "♥" : "♡"}</button>
    <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy">
    ${p.badge ? `<span class="badge ${badgeClass}">${escapeHtml(p.badge)}</span>` : ""}
  </div><div class="product-info"><h3>${escapeHtml(p.name)}</h3><div class="stars">★★★★★ <small>(4.8)</small></div>
  <p class="product-description">${escapeHtml(p.description || "اختيار عملي للاستخدام اليومي.")}</p>
  <div class="price">${money(p.price)} ${p.oldPrice ? `<span class="old">${money(p.oldPrice)}</span>` : ""}</div>
  <button class="add-btn" data-add="${p.id}">أضف إلى السلة 🛒</button></div><span class="product-arrow" aria-hidden="true">›</span></article>`;
}
function renderProducts() {
  const visibleSections = catalogSections.filter(section => state.category === "الكل" || section.category === state.category);
  let total = 0;
  const markup = visibleSections.map(section => {
    const list = filteredProducts(section);
    total += list.length;
    if (!list.length && !section.dynamic) return "";
    return `<div class="catalog-section${list.length ? "" : " empty-catalog-section"}" id="section-${escapeHtml(section.id)}"><div class="catalog-heading"><div><span class="eyebrow dark">${escapeHtml(section.id).toUpperCase()}</span><h3>${escapeHtml(section.title)}</h3><p>${escapeHtml(section.subtitle)}</p></div><a href="/category/${encodeURIComponent(section.slug)}">عرض الكل <span>←</span></a></div>${list.length ? `<div class="catalog-grid">${list.map(productCard).join("")}</div>` : '<p class="empty-products">القسم مضاف وجاهز لاستقبال المنتجات.</p>'}</div>`;
  }).join("");
  $("resultCount").textContent = `${total} منتج`;
  $("catalogSections").innerHTML = markup || "<p class=\"empty-products\">لا توجد منتجات مطابقة للبحث.</p>";
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function setCategory(category) {
  state.category = category;
  document.querySelectorAll(".category").forEach(el => {
    const active = el.dataset.pick===category;
    el.classList.toggle("active", active);
    el.setAttribute("aria-pressed", String(active));
  });
  renderProducts();
}
function toast(message) {
  const el=$("toast"); el.textContent=message; el.style.display="block";
  setTimeout(()=>el.style.display="none",1800);
}
function addToCart(id) {
  state.cart[id]=(state.cart[id]||0)+1; updateCart(); toast("تمت إضافة المنتج للسلة");
}
function updateCart() {
  localStorage.setItem("marwan-cart", JSON.stringify(state.cart));
  const entries=Object.entries(state.cart);
  $("cartCount").textContent=entries.reduce((sum,[,qty])=>sum+qty,0);
  $("cartItems").innerHTML=entries.length ? (entries.map(([id,qty])=>{
    const p=state.products.find(x=>x.id===Number(id));
    if (!p) return "";
    return `<div class="cart-line"><div><b>${escapeHtml(p.name)}</b><br>${money(p.price)} × ${qty}</div>
      <div class="qty"><button data-qty="${id}" data-delta="-1">−</button> ${qty} <button data-qty="${id}" data-delta="1">+</button></div></div>`;
  }).join("") || "<p>السلة فارغة حالياً.</p>") : "<p>السلة فارغة حالياً.</p>";
  const total=entries.reduce((sum,[id,qty])=>sum+(state.products.find(p=>p.id===Number(id))?.price || 0)*qty,0);
  $("cartTotal").textContent="الإجمالي: "+money(total);
}
function showModal(id,show=true){$(id).style.display=show?"block":"none";}
function checkout() {
  if (!Object.keys(state.cart).length) return toast("السلة فارغة");
  showModal("cartModal",false); showModal("checkoutModal");
}
async function submitOrder(event) {
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const customer={name:form.get("name"),phone:form.get("phone"),address:form.get("address"),notes:form.get("notes")};
  const items=Object.entries(state.cart).map(([productId,quantity])=>({productId:Number(productId),quantity}));
  const message=$("checkoutMessage"); message.textContent="جاري إرسال الطلب...";
  try {
    const res=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({customer,items})});
    const data=await res.json();
    if(!res.ok || !data.success) throw new Error(data.message || "تعذر تسجيل الطلب");
    message.textContent=`تم استلام طلبك بنجاح. احتفظ برقم الطلب الكامل: ${data.order.id} — الإجمالي ${money(data.order.total)}`;
    state.cart={}; updateCart(); event.currentTarget.reset();
    setTimeout(()=>showModal("checkoutModal",false),3500);
  } catch(err) { message.textContent=err.message; }
}
async function trackOrder(event) {
  event.preventDefault();
  const message=$("trackingMessage");
  message.textContent="جاري البحث عن الطلب...";
  try {
    const res=await fetch("/api/orders/track",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:$("trackingId").value.trim(),phone:$("trackingPhone").value.trim()})});
    const data=await res.json();
    if(!res.ok || !data.success) throw new Error(data.message || "تعذر البحث عن الطلب");
    const order=data.order;
    message.textContent=`حالة الطلب: ${order.status} — ${order.itemCount} منتج — الإجمالي ${money(order.total)}`;
  } catch(err) { message.textContent=err.message; }
}
document.addEventListener("click",event=>{
  const favorite=event.target.closest("[data-favorite]");
  if(favorite){
    const id=Number(favorite.dataset.favorite);
    const isFavorite=state.favorites.includes(id);
    state.favorites=isFavorite ? state.favorites.filter(item=>item!==id) : [...state.favorites,id];
    localStorage.setItem("marwan-favorites", JSON.stringify(state.favorites));
    renderProducts();
    toast(isFavorite?"تمت الإزالة من المفضلة":"تمت الإضافة للمفضلة");
    return;
  }
  const add=event.target.closest("[data-add]");
  if(add) addToCart(Number(add.dataset.add));
  const qty=event.target.closest("[data-qty]");
  if(qty){const id=Number(qty.dataset.qty);state.cart[id]=(state.cart[id]||0)+Number(qty.dataset.delta);if(state.cart[id]<=0)delete state.cart[id];updateCart();}
  const pick=event.target.closest("[data-pick]");
  if(pick) setCategory(pick.dataset.pick);
  const nav=event.target.closest("[data-category]");
  if(nav){event.preventDefault();setCategory(nav.dataset.category);$("products").scrollIntoView({behavior:"smooth"});}
});
$("search").addEventListener("input",renderProducts);
$("productSearch").addEventListener("input",renderProducts);
$("sort").addEventListener("change",renderProducts);
$("cartOpen").addEventListener("click",()=>{updateCart();showModal("cartModal")});
$("cartClose").addEventListener("click",()=>showModal("cartModal",false));
$("checkoutOpen").addEventListener("click",checkout);
$("checkoutClose").addEventListener("click",()=>showModal("checkoutModal",false));
$("checkoutForm").addEventListener("submit",submitOrder);
$("trackingForm").addEventListener("submit",trackOrder);
$("cartModal").addEventListener("click",e=>{if(e.target===$("cartModal"))showModal("cartModal",false)});
$("checkoutModal").addEventListener("click",e=>{if(e.target===$("checkoutModal"))showModal("checkoutModal",false)});
document.addEventListener("keydown",event=>{
  if(event.key === "Escape") {
    showModal("cartModal", false);
    showModal("checkoutModal", false);
  }
});
setCategory("الكل");
loadProducts();
