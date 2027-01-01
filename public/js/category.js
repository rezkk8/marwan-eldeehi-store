const pageState = { products: [], cart: loadCart(), favorites: loadFavorites(), config: null, categories: [] };
const money = n => Number(n).toLocaleString("en-US") + " ج.م";
const $ = id => document.getElementById(id);
const pageConfigs = {
  accessories: { title:"الإكسسوارات", subtitle:"كل منتجات المتجر في مكان واحد.", match:() => true },
  all: { title:"الإكسسوارات", subtitle:"كل منتجات المتجر في مكان واحد.", match:() => true },
  cases: { title:"جرابات موبايل", subtitle:"حماية وأناقة لموبايلك.", match:p => p.category === "جرابات" },
  cables: { title:"كابلات", subtitle:"شحن أسرع وأداء يعتمد عليه.", match:p => p.category === "كابلات" },
  headphones: { title:"سماعات", subtitle:"صوت نقي وتجربة استثنائية.", match:p => p.category === "هاند فري" && p.name.includes("سماعة") },
  handsfree: { title:"هاند فري", subtitle:"اختيارات عملية للاستخدام اليومي.", match:p => p.category === "هاند فري" && p.name.includes("هاند فري") },
  chargers: { title:"شواحن", subtitle:"طاقة آمنة وسرعة مناسبة.", match:p => p.category === "شواحن" },
  watches: { title:"ساعات ذكية", subtitle:"تابع يومك بستايل عصري.", match:p => p.category === "ساعات" }
};

function loadCart() {
  try { const saved=JSON.parse(localStorage.getItem("marwan-cart") || "{}"); return saved && typeof saved === "object" ? saved : {}; }
  catch { return {}; }
}
function loadFavorites() {
  try { const saved=JSON.parse(localStorage.getItem("marwan-favorites") || "[]"); return Array.isArray(saved) ? saved.map(Number).filter(Number.isFinite) : []; }
  catch { return []; }
}
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function currentSlug() {
  const slug = location.pathname.split("/").filter(Boolean).pop() || "accessories";
  try { return decodeURIComponent(slug); } catch { return slug; }
}
function productCard(p) {
  const favorite=pageState.favorites.includes(p.id);
  const badgeClass=p.badge?.includes("عرض") ? "badge-red" : p.badge?.includes("مميز") ? "badge-purple" : p.badge?.includes("جديد") ? "badge-green" : "badge-blue";
  return `<article class="product"><div class="product-img"><button class="product-favorite${favorite ? " active" : ""}" type="button" data-favorite="${p.id}" aria-label="${favorite ? "إزالة" : "إضافة"} ${escapeHtml(p.name)} من المفضلة">${favorite ? "♥" : "♡"}</button><img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy">${p.badge ? `<span class="badge ${badgeClass}">${escapeHtml(p.badge)}</span>` : ""}</div><div class="product-info"><h3>${escapeHtml(p.name)}</h3><div class="stars">★★★★★ <small>(4.8)</small></div><p class="product-description">${escapeHtml(p.description || "اختيار عملي للاستخدام اليومي.")}</p><div class="price">${money(p.price)} ${p.oldPrice ? `<span class="old">${money(p.oldPrice)}</span>` : ""}</div><button class="add-btn" data-add="${p.id}">أضف إلى السلة 🛒</button></div><span class="product-arrow" aria-hidden="true">›</span></article>`;
}
function filteredProducts() {
  const q=(($("categorySearch").value || "")+" "+($("categoryProductSearch").value || "")).trim().toLowerCase();
  let list=pageState.products.filter(p => pageState.config.match(p) && (!q || `${p.name} ${p.category} ${p.description || ""}`.toLowerCase().includes(q)));
  const sort=$("categorySort").value;
  if(sort === "low") list.sort((a,b)=>a.price-b.price);
  if(sort === "high") list.sort((a,b)=>b.price-a.price);
  return list;
}
function renderProducts() {
  const list=filteredProducts();
  $("categoryCount").textContent=`${list.length} منتج`;
  $("categoryGrid").innerHTML=list.map(productCard).join("") || '<p class="empty-products">لا توجد منتجات مطابقة.</p>';
}
function toast(message) { const el=$("toast"); el.textContent=message; el.style.display="block"; setTimeout(()=>el.style.display="none",1800); }
function updateCart() {
  localStorage.setItem("marwan-cart", JSON.stringify(pageState.cart));
  const entries=Object.entries(pageState.cart);
  $("cartCount").textContent=entries.reduce((sum,[,qty])=>sum+qty,0);
  $("cartItems").innerHTML=entries.length ? entries.map(([id,qty])=>{ const p=pageState.products.find(item=>item.id===Number(id)); if(!p) return ""; return `<div class="cart-line"><div><b>${escapeHtml(p.name)}</b><br>${money(p.price)} × ${qty}</div><div class="qty"><button data-qty="${id}" data-delta="-1">−</button> ${qty} <button data-qty="${id}" data-delta="1">+</button></div></div>`; }).join("") || "<p>السلة فارغة حالياً.</p>" : "<p>السلة فارغة حالياً.</p>";
  const total=entries.reduce((sum,[id,qty])=>sum+(pageState.products.find(p=>p.id===Number(id))?.price || 0)*qty,0);
  $("cartTotal").textContent="الإجمالي: "+money(total);
}
function showModal(id,show=true) { $(id).style.display=show ? "block" : "none"; }
function addToCart(id) { pageState.cart[id]=(pageState.cart[id] || 0)+1; updateCart(); toast("تمت إضافة المنتج للسلة"); }
async function submitOrder(event) {
  event.preventDefault();
  const form=new FormData(event.currentTarget); const items=Object.entries(pageState.cart).map(([productId,quantity])=>({productId:Number(productId),quantity})); const message=$("checkoutMessage"); message.textContent="جاري إرسال الطلب...";
  try {
    const res=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({customer:{name:form.get("name"),phone:form.get("phone"),address:form.get("address"),notes:form.get("notes")},items})});
    const data=await res.json(); if(!res.ok || !data.success) throw new Error(data.message || "تعذر تسجيل الطلب");
    message.textContent=`تم استلام طلبك بنجاح. رقم الطلب: ${data.order.id} — الإجمالي ${money(data.order.total)}`; pageState.cart={}; updateCart(); event.currentTarget.reset(); setTimeout(()=>showModal("checkoutModal",false),3500);
  } catch(err) { message.textContent=err.message; }
}
async function loadProducts() { try { const res=await fetch("/api/products"); const data=await res.json(); if(!res.ok || !data.success) throw new Error(); pageState.products=data.products; updateCart(); renderProducts(); } catch { $("categoryGrid").innerHTML='<p class="empty-products">حصلت مشكلة في تحميل المنتجات. حدّث الصفحة وجرب تاني.</p>'; } }

async function initializeCategoryPage() {
  const slug = currentSlug();
  try {
    const categoriesRes = await fetch("/api/categories");
    const categoriesData = await categoriesRes.json();
    if (categoriesRes.ok && categoriesData.success) pageState.categories = categoriesData.categories || [];
  } catch {}
  const dynamicCategory = pageState.categories.find(category => category.slug === slug);
  pageState.config = pageConfigs[slug] || (dynamicCategory ? { title: dynamicCategory.name, subtitle: dynamicCategory.description || "اختيارات عملية للاستخدام اليومي.", match: product => product.category === dynamicCategory.name } : pageConfigs.accessories);
  $("categoryTitle").textContent=pageState.config.title; $("categoryHeading").textContent=pageState.config.title; $("categorySubtitle").textContent=pageState.config.subtitle; document.title=`${pageState.config.title} | مروان الديهي`;
  await loadProducts();
}
document.addEventListener("click",event=>{
  const favorite=event.target.closest("[data-favorite]");
  if(favorite){ const id=Number(favorite.dataset.favorite); const active=pageState.favorites.includes(id); pageState.favorites=active ? pageState.favorites.filter(item=>item!==id) : [...pageState.favorites,id]; localStorage.setItem("marwan-favorites",JSON.stringify(pageState.favorites)); renderProducts(); toast(active ? "تمت الإزالة من المفضلة" : "تمت الإضافة للمفضلة"); return; }
  const add=event.target.closest("[data-add]"); if(add) addToCart(Number(add.dataset.add));
  const qty=event.target.closest("[data-qty]"); if(qty){ const id=Number(qty.dataset.qty); pageState.cart[id]=(pageState.cart[id] || 0)+Number(qty.dataset.delta); if(pageState.cart[id] <= 0) delete pageState.cart[id]; updateCart(); }
});
$("categorySearch").addEventListener("input",renderProducts); $("categoryProductSearch").addEventListener("input",renderProducts); $("categorySort").addEventListener("change",renderProducts);
$("cartOpen").addEventListener("click",()=>{updateCart();showModal("cartModal")}); $("cartClose").addEventListener("click",()=>showModal("cartModal",false)); $("checkoutOpen").addEventListener("click",()=>{if(!Object.keys(pageState.cart).length) return toast("السلة فارغة"); showModal("cartModal",false); showModal("checkoutModal")}); $("checkoutClose").addEventListener("click",()=>showModal("checkoutModal",false)); $("checkoutForm").addEventListener("submit",submitOrder); $("cartModal").addEventListener("click",e=>{if(e.target===$("cartModal")) showModal("cartModal",false)}); $("checkoutModal").addEventListener("click",e=>{if(e.target===$("checkoutModal")) showModal("checkoutModal",false)});
document.addEventListener("keydown",event=>{if(event.key === "Escape"){showModal("cartModal",false);showModal("checkoutModal",false);}});
initializeCategoryPage();
