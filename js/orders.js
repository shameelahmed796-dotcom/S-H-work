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
  const { data: o, error } = await sb.from("orders")
    .select("*, gigs(title)").eq("id", id).maybeSingle();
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
          <div class="flex justify-between font-semibold text-slate-900 border-t pt-2"><span>Escrow</span><span>${money(o.price_pkr)}</span></div>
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
  const box = $("#actions"); const b = (label, fn, cls = "bg-slate-900") =>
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
  if (isFreelancer && o.status === "in_progress") html += b("Start work", "start");
  if (isClient && o.status === "delivered") html += b("Accept delivery", "accept", "bg-brand");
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
  if (act === "start") res = await sb.rpc("mark_in_progress", { p_order_id: orderId });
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
