/* ===================== CONFIG ===================== */
window.SH = {
  const SUPABASE_URL = "https://zsmeakenbxtdmpkniiat.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_jsiB6___EPPaZxFVbaFj9g_TkN__WSk";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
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

/* ===================== AUTH ===================== */
window.me = null;

window.loadMe = async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { me = null; return; }
  const { data, error } = await sb.from("users").select("id,full_name,email,role").eq("id", session.user.id).maybeSingle();
  if (error) toast("Profile load nahi hua: " + error.message);
  me = data || null;
};

let authMode = "signin";
window.openAuth = (mode = "signin") => {
  authMode = mode;
  const m = $("#authModal"); m.classList.remove("hidden"); m.classList.add("flex");
  document.querySelectorAll(".auth-tab").forEach(b => {
    const on = b.dataset.mode === mode;
    b.classList.toggle("bg-slate-900", on); b.classList.toggle("text-white", on);
  });
  $("#nameWrap").classList.toggle("hidden", mode !== "signup");
  $("#authSubmit").textContent = mode === "signup" ? "Create account" : "Sign in";
  $("#authErr").classList.add("hidden");
};
const closeAuth = () => { $("#authModal").classList.add("hidden"); $("#authModal").classList.remove("flex"); };

document.querySelectorAll(".auth-tab").forEach(b => b.onclick = () => openAuth(b.dataset.mode));
$("#authClose").onclick = closeAuth;
$("#authModal").onclick = e => { if (e.target.id === "authModal") closeAuth(); };

$("#authForm").onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const email = f.get("email").trim(), password = f.get("password");
  const btn = $("#authSubmit"), err = $("#authErr");
  btn.disabled = true; err.classList.add("hidden");
  try {
    if (authMode === "signup") {
      const name = (f.get("name") || "").trim(), role = f.get("role");
      if (!name) throw new Error("Naam zaroori hai.");
      if (!["client", "freelancer"].includes(role)) throw new Error("Role ghalat hai.");
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: name, role } } });
      if (error) throw error;
      if (data.session) { await loadMe(); closeAuth(); toast("Account ban gaya."); route(); }
      else { closeAuth(); toast("Email confirm karein, phir sign in karein."); }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await loadMe(); closeAuth(); toast("Sign in ho gaye."); route();
    }
  } catch (ex) {
    err.textContent = ex.message || "Kuch ghalat ho gaya."; err.classList.remove("hidden");
  } finally { btn.disabled = false; }
};

window.signOut = async () => {
  await sb.auth.signOut(); me = null; toast("Sign out ho gaye.");
  location.hash = "#/"; route();
};

window.renderNav = () => {
  $("#nav").innerHTML = me ? `
    <a href="#/" class="px-3 py-2 hover:text-brand">Services</a>
    <a href="#/orders" class="px-3 py-2 hover:text-brand">Orders</a>
    ${me.role === "freelancer" ? `<a href="#/new-gig" class="px-3 py-2 hover:text-brand">Post a Gig</a>` : ""}
    ${me.role === "admin" ? `<a href="#/admin" class="px-3 py-2 hover:text-brand">Admin</a>` : ""}
    <a href="#/wallet" class="px-3 py-2 hover:text-brand">Wallet</a>
    <span class="hidden sm:inline text-slate-500 px-2">${esc(me.full_name)}</span>
    <button id="logoutBtn" class="border border-slate-300 rounded-full px-4 py-1.5 hover:border-brand">Sign out</button>`
  : `
    <a href="#/" class="px-3 py-2 hover:text-brand">Services</a>
    <button onclick="openAuth('signin')" class="px-4 py-1.5 hover:text-brand">Sign in</button>
    <button onclick="openAuth('signup')" class="bg-brand hover:bg-brand-dark text-white font-semibold px-4 py-1.5 rounded-full">Join</button>`;
  const lo = $("#logoutBtn"); if (lo) lo.onclick = signOut;
};

sb.auth.onAuthStateChange(async (evt) => {
  if (evt === "SIGNED_OUT") me = null;
});

/* ===================== GIGS ===================== */
window.renderGigList = async (cat) => {
  let q = sb.from("gigs")
    .select("id,title,category,price_pkr,packages,images,users!gigs_owner_id_fkey(full_name)")
    .eq("status", "active").order("created_at", { ascending: false });
  if (cat) q = q.eq("category", cat);
  const { data, error } = await q;
  if (error) throw error;

  $("#app").innerHTML = `
    <div class="flex flex-wrap gap-2 mb-6">
      ${["All", ...SH.CATEGORIES].map(c => `<a href="#/?cat=${encodeURIComponent(c === "All" ? "" : c)}"
        class="px-4 py-1.5 rounded-full text-sm border ${(cat || "All") === c ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-300 hover:border-brand"}">${esc(c)}</a>`).join("")}
    </div>
    ${data.length ? `<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">${data.map(g => `
      <a href="#/gig/${esc(g.id)}" class="block bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition">
        <div class="aspect-video bg-slate-100">${g.images?.[0] ? `<img src="${esc(g.images[0])}" alt="" loading="lazy" class="w-full h-full object-cover">` : ""}</div>
        <div class="p-5">
          <p class="text-xs uppercase tracking-wide text-brand-dark font-semibold">${esc(g.category)}</p>
          <p class="font-semibold mt-2 leading-snug min-h-[3rem]">${esc(g.title)}</p>
          <p class="text-sm text-slate-500 mt-2">by ${esc(g.users?.full_name || "Freelancer")}</p>
          <p class="mt-3 text-right"><span class="text-xs text-slate-500">Starting at</span> <span class="font-bold">${money(g.price_pkr)}</span></p>
        </div>
      </a>`).join("")}</div>`
    : `<div class="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center text-slate-500">Abhi koi service available nahi hai.</div>`}`;
};

window.renderGig = async (id) => {
  const { data: g, error } = await sb.from("gigs")
    .select("*, users!gigs_owner_id_fkey(full_name)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!g) { $("#app").innerHTML = `<p class="text-slate-500">Gig nahi mili.</p>`; return; }
  const pkgs = Array.isArray(g.packages) ? g.packages : [];
  const canOrder = me && me.role === "client";

  $("#app").innerHTML = `
    <a href="#/" class="text-sm text-slate-500 hover:text-brand">← Back to services</a>
    <div class="grid lg:grid-cols-3 gap-8 mt-4">
      <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
        <p class="text-xs uppercase tracking-wide text-brand-dark font-semibold">${esc(g.category)}</p>
        <h1 class="text-2xl font-bold mt-2">${esc(g.title)}</h1>
        <p class="text-sm text-slate-500 mt-2">by ${esc(g.users?.full_name || "Freelancer")}</p>
        ${g.images?.[0] ? `<img src="${esc(g.images[0])}" alt="" class="mt-5 w-full rounded-xl aspect-video object-cover">` : ""}
        <h2 class="font-bold mt-6 mb-2">About this service</h2>
        <p class="text-slate-600 whitespace-pre-line">${esc(g.description || "")}</p>
      </div>
      <aside class="bg-white rounded-2xl border border-slate-200 p-6 h-fit space-y-4">
        <div class="grid grid-cols-3 text-sm font-semibold border border-slate-200 rounded-lg overflow-hidden" id="pkgTabs">
          ${pkgs.map((p, i) => `<button data-i="${i}" class="py-2 text-slate-500">${esc(p.name || SH.PKG_NAMES[i])}</button>`).join("")}
        </div>
        <div id="pkgBody" class="space-y-3"></div>
        ${canOrder ? `
          <textarea id="reqTxt" rows="4" class="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Apni requirements likhein (brand, colors, details...)"></textarea>
          <button id="orderBtn" class="w-full bg-brand hover:bg-brand-dark text-white font-semibold py-3 rounded-xl">Order karein</button>
          <p class="text-xs text-slate-400 text-center">Payment escrow mein rahegi jab tak aap kaam approve na karein.</p>`
        : !me ? `<button onclick="openAuth('signin')" class="w-full bg-slate-900 text-white font-semibold py-3 rounded-xl">Order ke liye sign in karein</button>`
        : me.role !== "client" ? `<p class="text-sm text-slate-500">Sirf clients order kar sakte hain.</p>` : ""}
      </aside>
    </div>`;

  let selected = 0;
  const showPkg = i => {
    selected = i;
    document.querySelectorAll("#pkgTabs button").forEach(b => {
      const on = +b.dataset.i === i;
      b.className = `py-2 ${on ? "bg-brand-soft text-brand-dark" : "text-slate-500"}`;
    });
    const p = pkgs[i]; if (!p) return;
    const fee = Math.round(p.price_pkr * 0.05);
    $("#pkgBody").innerHTML = `
      <div class="flex justify-between"><span class="text-slate-500">Price</span><span class="font-bold text-xl">${money(p.price_pkr)}</span></div>
      <div class="flex justify-between text-sm"><span class="text-slate-500">Delivery</span><span>${p.delivery_days} din</span></div>
      <div class="flex justify-between text-sm"><span class="text-slate-500">Revisions</span><span>${p.revisions_limit == null ? "Unlimited" : p.revisions_limit}</span></div>
      <ul class="text-sm list-disc pl-5 text-slate-600">${(p.deliverables || []).map(d => `<li>${esc(d)}</li>`).join("")}</ul>
      <div class="flex justify-between text-sm text-slate-500 border-t pt-3"><span>Service fee (5%)</span><span>${money(fee)}</span></div>
      <div class="flex justify-between font-semibold"><span>Total</span><span>${money(p.price_pkr + fee)}</span></div>`;
  };
  document.querySelectorAll("#pkgTabs button").forEach(b => b.onclick = () => showPkg(+b.dataset.i));
  if (pkgs.length) showPkg(0);

  const btn = $("#orderBtn");
  if (btn) btn.onclick = async () => {
    const requirements = $("#reqTxt").value.trim();
    if (!requirements) return toast("Pehle requirements likhein.");
    btn.disabled = true;
    const { data: orderId, error: oErr } = await sb.rpc("create_order", {
      p_gig_id: g.id, p_pkg: selected, p_requirements: requirements
    });
    if (oErr) { btn.disabled = false; return toast("Order fail: " + oErr.message); }
    toast("Order ban gaya. Payment details submit karein.");
    location.hash = "#/order/" + orderId;
  };
};

window.renderNewGig = () => {
  if (!me) { openAuth("signin"); return $("#app").innerHTML = `<p class="text-slate-500">Pehle sign in karein.</p>`; }
  if (me.role !== "freelancer") return $("#app").innerHTML = `<p class="text-slate-500">Sirf freelancers gig post kar sakte hain.</p>`;

  const pkgFields = SH.PKG_NAMES.map((n, i) => `
    <div class="border border-slate-200 rounded-xl p-4 space-y-2">
      <p class="font-semibold text-sm">${n} package</p>
      <input name="p${i}_price" type="number" min="300" required placeholder="Price (PKR)" class="w-full border rounded-lg px-3 py-2 text-sm">
      <input name="p${i}_days" type="number" min="1" required placeholder="Delivery (din)" class="w-full border rounded-lg px-3 py-2 text-sm">
      <input name="p${i}_rev" type="number" min="0" ${i === 2 ? 'placeholder="Revisions (khaali = unlimited)"' : 'required placeholder="Revisions"'} class="w-full border rounded-lg px-3 py-2 text-sm">
      <textarea name="p${i}_items" rows="3" required placeholder="Deliverables (har line ek item)" class="w-full border rounded-lg px-3 py-2 text-sm"></textarea>
    </div>`).join("");

  $("#app").innerHTML = `
    <h1 class="text-2xl font-bold mb-2">Gig banayein</h1>
    <p class="text-sm text-slate-500 mb-6">Gig admin approval ke baad live hogi.</p>
    <form id="gigForm" class="bg-white rounded-2xl border border-slate-200 p-6 max-w-3xl space-y-4">
      <input name="title" required maxlength="120" placeholder="Gig title" class="w-full border rounded-lg px-3 py-2 text-sm">
      <select name="category" required class="w-full border rounded-lg px-3 py-2 text-sm">
        <option value="">Category chunein</option>
        ${SH.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join("")}
      </select>
      <textarea name="description" rows="5" placeholder="Apni service ki tafseel" class="w-full border rounded-lg px-3 py-2 text-sm"></textarea>
      <div class="grid md:grid-cols-3 gap-4">${pkgFields}</div>
      <button id="gigSubmit" class="bg-brand hover:bg-brand-dark text-white font-semibold px-6 py-2.5 rounded-lg">Submit for approval</button>
    </form>`;

  $("#gigForm").onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const packages = SH.PKG_NAMES.map((name, i) => ({
      name,
      price_pkr: Number(f[`p${i}_price`]),
      delivery_days: Number(f[`p${i}_days`]),
      revisions_limit: i === 2 ? (f[`p${i}_rev`] === "" ? null : Number(f[`p${i}_rev`])) : Number(f[`p${i}_rev`]),
      deliverables: f[`p${i}_items`].split("\n").map(s => s.trim()).filter(Boolean)
    }));
    const btn = $("#gigSubmit"); btn.disabled = true;
    const { data, error } = await sb.from("gigs").insert({
      owner_id: me.id,
      title: f.title.trim(),
      category: f.category,
      description: (f.description || "").trim(),
      price_pkr: packages[0].price_pkr,
      packages,
      status: "pending"
    }).select("id").single();
    btn.disabled = false;
    if (error) return toast("Gig save nahi hua: " + error.message);
    toast("Gig submit ho gaya. Admin approval ka intezar karein.");
    location.hash = "#/gig/" + data.id;
  };
};

/* ===================== ORDERS + CHAT ===================== */
window.renderOrders = async () => {
  if (!me) { $("#app").innerHTML = `<p class="text-slate-500">Orders dekhne ke liye sign in karein.</p>`; return; }
  const col = me.role === "client" ? "client_id" : "freelancer_id";
  const { data, error } = await sb.from("orders")
    .select("id,status,price_pkr,client_fee_pkr,freelancer_fee_pkr,created_at,gigs(title)")
    .eq(col, me.id).order("created_at", { ascending: false });
  if (error) throw error;

  $("#app").innerHTML = `
    <h1 class="text-2xl font-bold mb-6">${me.role === "client" ? "Mere orders" : "Mojooda orders"}</h1>
    ${data.length ? `<div class="space-y-4">${data.map(o => `
      <a href="#/order/${esc(o.id)}" class="block bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition">
        <div class="flex flex-wrap justify-between gap-3">
          <p class="font-semibold">${esc(o.gigs?.title || "Gig")}</p>
          <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-soft text-brand-dark">${ORDER_LABEL[o.status] || esc(o.status)}</span>
        </div>
        <p class="text-sm text-slate-500 mt-2">${money(o.price_pkr)} · ${new Date(o.created_at).toLocaleDateString("en-PK")}</p>
      </a>`).join("")}</div>`
    : `<div class="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center text-slate-500">Abhi koi order nahi hai.</div>`}`;
};

let chatChannel = null;

window.renderOrder = async (id) => {
  const { data: o, error } = await sb.from("orders").select("*, gigs(title)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!o) { $("#app").innerHTML = `<p class="text-slate-500">Order nahi mila.</p>`; return; }
  const isClient = me.id === o.client_id;
  const isFreelancer = me.id === o.freelancer_id;

  $("#app").innerHTML = `
    <a href="#/orders" class="text-sm text-slate-500 hover:text-brand">← Orders</a>
    <div class="grid lg:grid-cols-5 gap-6 mt-4">
      <aside class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 h-fit">
        <div>
          <p class="text-xs text-slate-500">Order ${esc(o.id.slice(0, 8))}</p>
          <h1 class="font-bold text-lg">${esc(o.gigs?.title || "Gig")}</h1>
          <span class="inline-block mt-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-soft text-brand-dark">${ORDER_LABEL[o.status] || esc(o.status)}</span>
        </div>
        <div class="text-sm space-y-1.5 text-slate-600">
          <div class="flex justify-between"><span>Price</span><span>${money(o.price_pkr)}</span></div>
          <div class="flex justify-between"><span>Client fee (5%)</span><span>${money(o.client_fee_pkr)}</span></div>
          <div class="flex justify-between"><span>Seller fee (5%)</span><span>-${money(o.freelancer_fee_pkr)}</span></div>
        </div>
        <div>
          <p class="text-sm font-semibold mb-1">Requirements</p>
          <p class="text-sm text-slate-600 whitespace-pre-line">${esc(o.requirements || "—")}</p>
        </div>
        <div id="actions" class="space-y-3"></div>
      </aside>

      <section class="lg:col-span-3 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden min-h-[480px]">
        <header class="px-5 py-3 border-b border-slate-200 font-semibold text-sm">Chat</header>
        <div id="msgs" class="flex-1 overflow-y-auto p-5 space-y-3"></div>
        <form id="chatForm" class="border-t border-slate-200 p-3 flex gap-2">
          <input id="chatIn" maxlength="2000" placeholder="Message likhein..." class="flex-1 rounded-full border-slate-300 text-sm px-4">
          <button class="bg-brand hover:bg-brand-dark text-white text-sm font-semibold px-5 py-2 rounded-full">Send</button>
        </form>
      </section>
    </div>`;

  renderActions(o, isClient, isFreelancer);
  await renderExtras(o, isClient, isFreelancer);
  await loadMessages(o.id);
  subscribeMessages(o.id);

  $("#chatForm").onsubmit = async e => {
    e.preventDefault();
    const input = $("#chatIn"); const body = input.value.trim(); if (!body) return;
    input.value = "";
    const { error: mErr } = await sb.from("messages").insert({ order_id: o.id, sender_id: me.id, body });
    if (mErr) toast("Message nahi gaya: " + mErr.message);
  };
};

function renderActions(o, isClient, isFreelancer) {
  const box = $("#actions");
  const b = (label, fn, cls = "bg-slate-900") =>
    `<button data-act="${fn}" class="w-full ${cls} hover:opacity-90 text-white font-semibold py-2.5 rounded-lg">${label}</button>`;
  let html = "";
  if (isClient && o.status === "payment_review") html += `
    <form id="payForm" class="space-y-2">
      <p class="text-sm font-semibold">Payment details</p>
      <input name="method" required placeholder="Method (EasyPaisa, JazzCash, Bank...)" class="w-full border rounded-lg px-3 py-2 text-sm">
      <input name="txn" required placeholder="Transaction ID" class="w-full border rounded-lg px-3 py-2 text-sm">
      <input name="proof" type="url" placeholder="Screenshot ka link (optional)" class="w-full border rounded-lg px-3 py-2 text-sm">
      <button class="w-full bg-brand hover:bg-brand-dark text-white font-semibold py-2.5 rounded-lg">Payment submit karein</button>
    </form>`;
  if (isFreelancer && o.status === "in_progress") html += b("Mark delivered", "deliver", "bg-brand");
  if (isClient && o.status === "delivered") html += b("Accept delivery", "accept", "bg-brand");
  if (isFreelancer && o.status === "payment_review") html += `<p class="text-sm text-slate-500">Payment verify hone ka intezar hai.</p>`;
  box.innerHTML = html;

  box.querySelectorAll("[data-act]").forEach(btn => btn.onclick = () => runAction(o.id, btn.dataset.act));
  const pf = $("#payForm");
  if (pf) pf.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(pf);
    const { error } = await sb.rpc("submit_payment", {
      p_order_id: o.id, p_method: f.get("method"), p_txn_id: f.get("txn"), p_proof_url: f.get("proof") || null
    });
    if (error) return toast("Fail: " + error.message);
    toast("Payment submit ho gaya. Admin verify karega."); route();
  };
}

async function runAction(orderId, act) {
  let res;
  if (act === "deliver") {
    const url = prompt("Deliverable ka link (Drive, Google, etc.)");
    if (!url) return;
    res = await sb.rpc("mark_delivered", { p_order_id: orderId, p_deliverable_url: url });
  }
  if (act === "accept") res = await sb.rpc("accept_delivery", { p_order_id: orderId });
  if (res?.error) return toast("Fail: " + res.error.message);
  toast("Status update ho gaya."); route();
}

async function loadMessages(orderId) {
  const { data, error } = await sb.from("messages").select("id,sender_id,body,created_at")
    .eq("order_id", orderId).order("created_at", { ascending: true });
  if (error) return toast("Messages load nahi hue.");
  drawMessages(data);
}
function drawMessages(list) {
  const box = $("#msgs"); if (!box) return;
  box.innerHTML = list.map(m => {
    const mine = m.sender_id === me.id;
    return `<div class="flex ${mine ? "justify-end" : "justify-start"}">
      <div class="max-w-[78%] ${mine ? "bg-brand text-white rounded-2xl rounded-br-sm" : "bg-slate-100 rounded-2xl rounded-bl-sm"} px-4 py-2.5 text-sm whitespace-pre-line">${esc(m.body)}</div>
    </div>`;
  }).join("");
  box.scrollTop = box.scrollHeight;
}
function subscribeMessages(orderId) {
  if (chatChannel) sb.removeChannel(chatChannel);
  chatChannel = sb.channel("order-" + orderId)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `order_id=eq.${orderId}` },
      () => loadMessages(orderId))
    .subscribe();
}

/* ===================== REVIEWS + DISPUTES ===================== */
window.renderExtras = async (o, isClient, isFreelancer) => {
  const box = $("#actions");
  let html = "";

  if (o.status === "disputed")
    html += `<p class="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">Dispute khula hai. Admin review kar raha hai, escrow freeze hai.</p>`;

  if (isClient && o.status === "delivered") html += `
    <form id="disputeForm" class="space-y-2 border-t pt-3">
      <p class="text-sm font-semibold">Kaam pasand nahi aaya?</p>
      <textarea name="reason" rows="3" minlength="10" required placeholder="Problem likhein (kam az kam 10 characters)" class="w-full border rounded-lg px-3 py-2 text-sm"></textarea>
      <button class="w-full border border-red-300 text-red-600 font-semibold py-2 rounded-lg">Dispute kholein</button>
    </form>`;

  if (o.status === "completed") {
    const { data: rv } = await sb.from("reviews").select("rating,comment").eq("order_id", o.id).maybeSingle();
    if (rv) html += `<div class="border-t pt-3 text-sm"><p>Review: <span class="text-amber-400">${"★".repeat(rv.rating)}</span></p><p class="text-slate-600 mt-1">${esc(rv.comment || "")}</p></div>`;
    else if (isClient) html += `
      <form id="reviewForm" class="space-y-2 border-t pt-3">
        <p class="text-sm font-semibold">Review dein</p>
        <select name="rating" required class="w-full border rounded-lg px-3 py-2 text-sm">
          <option value="5">★★★★★ (5)</option><option value="4">★★★★ (4)</option>
          <option value="3">★★★ (3)</option><option value="2">★★ (2)</option><option value="1">★ (1)</option>
        </select>
        <textarea name="comment" rows="3" maxlength="1000" placeholder="Apna tajurba likhein (optional)" class="w-full border rounded-lg px-3 py-2 text-sm"></textarea>
        <button class="w-full bg-slate-900 text-white font-semibold py-2 rounded-lg">Review submit karein</button>
      </form>`;
  }

  box.insertAdjacentHTML("beforeend", html);

  const df = $("#disputeForm");
  if (df) df.onsubmit = async e => {
    e.preventDefault();
    const reason = new FormData(df).get("reason").trim();
    const { error } = await sb.rpc("open_dispute", { p_order_id: o.id, p_reason: reason });
    if (error) return toast("Fail: " + error.message);
    toast("Dispute khul gaya. Admin review karega."); route();
  };

  const rf = $("#reviewForm");
  if (rf) rf.onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(rf);
    const { error } = await sb.rpc("submit_review", { p_order_id: o.id, p_rating: Number(f.get("rating")), p_comment: f.get("comment") || "" });
    if (error) return toast("Fail: " + error.message);
    toast("Review submit ho gaya. Shukriya!"); route();
  };
};

/* ===================== WALLET ===================== */
window.renderWallet = async () => {
  if (!me) { $("#app").innerHTML = `<p class="text-slate-500">Sign in karein.</p>`; return; }
  const [{ data: w }, { data: tx }] = await Promise.all([
    sb.from("wallets").select("balance_pkr").eq("user_id", me.id).maybeSingle(),
    sb.from("transactions").select("id,type,amount_pkr,status,created_at").eq("user_id", me.id).order("created_at", { ascending: false }).limit(50)
  ]);
  const balance = w?.balance_pkr ?? 0;
  $("#app").innerHTML = `
    <h1 class="text-2xl font-bold mb-6">Wallet</h1>
    <div class="grid md:grid-cols-2 gap-6">
      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <p class="text-sm text-slate-500">Available balance</p>
        <p class="text-3xl font-extrabold mt-1">${money(balance)}</p>
        <form id="wdForm" class="mt-5 space-y-2">
          <input name="amount" type="number" min="${SH.MIN_WITHDRAWAL}" required placeholder="Amount (min ${money(SH.MIN_WITHDRAWAL)})" class="w-full border rounded-lg px-3 py-2 text-sm">
          <input name="method" required placeholder="Method (EasyPaisa, JazzCash, Bank...)" class="w-full border rounded-lg px-3 py-2 text-sm">
          <input name="account" required placeholder="Account number / IBAN" class="w-full border rounded-lg px-3 py-2 text-sm">
          <button class="w-full bg-slate-900 text-white font-semibold py-2.5 rounded-lg">Withdraw request</button>
          <p class="text-xs text-slate-400">Admin 1 din ke andar payout karega.</p>
        </form>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-6">
        <p class="font-semibold mb-3">Transactions</p>
        <ul class="divide-y divide-slate-100 text-sm">
          ${(tx || []).map(t => `<li class="py-2 flex justify-between gap-3">
            <span>${esc(t.type.replace("_", " "))} <span class="text-xs text-slate-400">· ${esc(t.status)}</span></span>
            <span class="font-medium">${money(t.amount_pkr)}</span></li>`).join("") || `<li class="py-4 text-slate-500">Abhi koi transaction nahi.</li>`}
        </ul>
      </div>
    </div>`;

  $("#wdForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const amount = Number(f.get("amount"));
    if (amount < SH.MIN_WITHDRAWAL) return toast("Minimum withdrawal " + money(SH.MIN_WITHDRAWAL));
    const { error } = await sb.rpc("request_withdrawal", { p_amount: amount, p_method: f.get("method"), p_account: f.get("account") });
    if (error) return toast("Fail: " + error.message);
    toast("Withdrawal request bhej di gayi."); route();
  };
};

/* ===================== ADMIN ===================== */
window.renderAdmin = async (tab = "payments") => {
  if (!me || me.role !== "admin") { $("#app").innerHTML = `<p class="text-slate-500">Ye page sirf admin ke liye hai.</p>`; return; }
  const tabs = [["payments", "Payments"], ["gigs", "Gigs"], ["withdrawals", "Withdrawals"], ["disputes", "Disputes"]];
  $("#app").innerHTML = `
    <h1 class="text-2xl font-bold mb-6">Admin panel</h1>
    <div class="flex flex-wrap gap-2 mb-6 text-sm">${tabs.map(([k, l]) => `<a href="#/admin/${k}" class="px-4 py-1.5 rounded-full border ${tab === k ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-300"}">${l}</a>`).join("")}</div>
    <div id="adminBody" class="space-y-4"></div>`;

  const body = $("#adminBody");
  const loaders = { payments: loadPayments, gigs: loadGigs, withdrawals: loadWithdrawals, disputes: loadDisputes };
  await (loaders[tab] || loadPayments)(body);

  body.onclick = async e => {
    const b = e.target.closest("[data-rpc]"); if (!b) return;
    b.disabled = true;
    const { error } = await sb.rpc(b.dataset.rpc, JSON.parse(b.dataset.args));
    if (error) { b.disabled = false; return toast("Fail: " + error.message); }
    toast("Ho gaya."); route();
  };
};

const empty = t => `<div class="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-slate-500">${t}</div>`;
const abtn = (label, rpc, args, cls) => `<button data-rpc="${rpc}" data-args='${JSON.stringify(args)}' class="${cls} text-white text-sm font-semibold px-4 py-2 rounded-lg">${label}</button>`;

async function loadPayments(body) {
  const { data, error } = await sb.from("orders")
    .select("id,price_pkr,pay_method,txn_id,proof_url,created_at,gigs(title)")
    .eq("status", "payment_review").order("created_at");
  if (error) throw error;
  body.innerHTML = data.length ? data.map(o => `
    <div class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap justify-between gap-4">
      <div class="text-sm space-y-1">
        <p class="font-semibold">${esc(o.gigs?.title)}</p>
        <p>Amount: <strong>${money(o.price_pkr)}</strong> · ${esc(o.pay_method || "")}</p>
        <p>Txn ID: <code>${esc(o.txn_id || "—")}</code></p>
        ${o.proof_url ? `<a href="${esc(o.proof_url)}" target="_blank" rel="noopener" class="text-brand-dark underline">Screenshot dekhein</a>` : ""}
      </div>
      <div class="flex gap-2 items-start">${abtn("Verify payment", "admin_verify_payment", { p_order_id: o.id }, "bg-brand hover:bg-brand-dark")}</div>
    </div>`).join("") : empty("Verify karne ke liye koi payment nahi.");
}

async function loadGigs(body) {
  const { data, error } = await sb.from("gigs")
    .select("id,title,category,price_pkr,created_at,users!gigs_owner_id_fkey(full_name)")
    .eq("status", "pending").order("created_at");
  if (error) throw error;
  body.innerHTML = data.length ? data.map(g => `
    <div class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap justify-between gap-4">
      <div class="text-sm"><p class="font-semibold">${esc(g.title)}</p>
        <p class="text-slate-500">${esc(g.category)} · ${esc(g.users?.full_name || "")} · ${money(g.price_pkr)}</p>
        <a href="#/gig/${esc(g.id)}" class="text-brand-dark underline">Gig dekhein</a></div>
      <div class="flex gap-2 items-start">
        ${abtn("Approve", "admin_set_gig_status", { p_gig_id: g.id, p_status: "active" }, "bg-brand hover:bg-brand-dark")}
        ${abtn("Reject", "admin_set_gig_status", { p_gig_id: g.id, p_status: "rejected" }, "bg-red-600 hover:bg-red-700")}
      </div>
    </div>`).join("") : empty("Koi gig approval ke liye pending nahi.");
}

async function loadWithdrawals(body) {
  const { data, error } = await sb.from("transactions")
    .select("id,amount_pkr,method,account,created_at,users!transactions_user_id_fkey(full_name)")
    .eq("type", "withdrawal").eq("status", "pending").order("created_at");
  if (error) throw error;
  body.innerHTML = data.length ? data.map(t => `
    <div class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap justify-between gap-4">
      <div class="text-sm space-y-1">
        <p class="font-semibold">${esc(t.users?.full_name || "User")}</p>
        <p>${money(t.amount_pkr)} · ${esc(t.method || "")}</p>
        <p>Account: <code>${esc(t.account || "—")}</code></p>
      </div>
      <div class="flex gap-2 items-start">
        ${abtn("Paid", "admin_process_withdrawal", { p_tx_id: t.id, p_decision: "paid" }, "bg-brand hover:bg-brand-dark")}
        ${abtn("Reject", "admin_process_withdrawal", { p_tx_id: t.id, p_decision: "rejected" }, "bg-red-600 hover:bg-red-700")}
      </div>
    </div>`).join("") : empty("Koi pending withdrawal nahi.");
}

async function loadDisputes(body) {
  const { data, error } = await sb.from("disputes")
    .select("id,reason,created_at,orders(id,price_pkr,client_id,freelancer_id,gigs(title))")
    .eq("status", "open").order("created_at");
  if (error) throw error;
  body.innerHTML = data.length ? data.map(d => `
    <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div class="text-sm">
        <p class="font-semibold">${esc(d.orders?.gigs?.title || "Order")} · ${money(d.orders?.price_pkr)}</p>
        <p class="text-slate-600 mt-2 whitespace-pre-line">Client ki shikayat: ${esc(d.reason)}</p>
        <a href="#/order/${esc(d.orders?.id)}" class="text-brand-dark underline">Chat aur files dekhein</a>
      </div>
      <div class="flex gap-2">
        ${abtn("Client ko refund", "admin_resolve_dispute", { p_dispute_id: d.id, p_outcome: "resolved_refund" }, "bg-slate-900 hover:bg-slate-700")}
        ${abtn("Freelancer ko release", "admin_resolve_dispute", { p_dispute_id: d.id, p_outcome: "resolved_release" }, "bg-brand hover:bg-brand-dark")}
      </div>
    </div>`).join("") : empty("Koi open dispute nahi.");
}

/* ===================== ROUTER + BOOT ===================== */
window.route = async () => {
  renderNav();
  const [path, qs] = (location.hash.replace(/^#/, "") || "/").split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  $("#app").innerHTML = `<p class="text-slate-400 text-sm">Loading...</p>`;
  try {
    if (parts[0] === "gig" && parts[1]) return await renderGig(parts[1]);
    if (parts[0] === "order" && parts[1]) {
      if (!me) { openAuth("signin"); return $("#app").innerHTML = `<p class="text-slate-500">Pehle sign in karein.</p>`; }
      return await renderOrder(parts[1]);
    }
    if (parts[0] === "orders") return await renderOrders();
    if (parts[0] === "new-gig") return renderNewGig();
    if (parts[0] === "wallet") return await renderWallet();
    if (parts[0] === "admin") return await renderAdmin(parts[1] || "payments");
    return await renderGigList(params.get("cat"));
  } catch (ex) {
    $("#app").innerHTML = `<p class="text-red-600">Error: ${esc(ex.message)}</p>`;
  }
};

window.addEventListener("hashchange", route);
sb.auth.onAuthStateChange(async (evt) => {
  if (evt === "SIGNED_IN" || evt === "SIGNED_OUT") { await loadMe(); renderNav(); }
});

$("#yr").textContent = new Date().getFullYear();
(async () => { await loadMe(); route(); })();
