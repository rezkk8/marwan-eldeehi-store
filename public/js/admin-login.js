const form = document.getElementById("loginForm");
const button = document.getElementById("loginButton");
const errorBox = document.getElementById("loginError");

function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next") || "/admin/products";
  return next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin/products";
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  errorBox.textContent = "";
  button.disabled = true;
  button.textContent = "جاري التحقق...";
  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("username").value,
        password: document.getElementById("password").value
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || "بيانات الدخول غير صحيحة.");
    window.location.replace(safeNext());
  } catch (error) {
    errorBox.textContent = error.message;
    button.disabled = false;
    button.textContent = "دخول لوحة الإدارة";
  }
});
