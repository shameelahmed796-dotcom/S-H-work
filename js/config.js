window.SH = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-KEY",
  CATEGORIES: ["Web Development", "Graphics & Design", "Video Editing", "Writing & Translation"],
  PKG_NAMES: ["Basic", "Standard", "Premium"],
  MIN_WITHDRAWAL: 2000
};
window.sb = window.supabase.createClient(SH.SUPABASE_URL, SH.SUPABASE_ANON_KEY);

window.$ = s => document.querySelector(s);
window.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
window.money = n => "PKR " + Math.round(Number(n) || 0).toLocaleString("en-PK");
window.toast = msg => {
  const t = $("#toast"); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(t._h); t._h = setTimeout(() => t.style.opacity = 0, 2600);
};
window.ORDER_LABEL = {
  payment_review: "Payment verification", in_progress: "In progress", delivered: "Delivered",
  revision: "Revision", disputed: "Disputed", completed: "Completed", refunded: "Refunded", rejected: "Rejected"
};
