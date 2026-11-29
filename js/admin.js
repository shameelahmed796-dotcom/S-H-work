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

  // Delegated actions: data-rpc = function name, data-args = JSON
  body.onclick = async e => {
    const b = e.target.closest("[data-rpc]"); if (!b) return;
    b.disabled = true;
    const { error } = await sb.rpc(b.dataset.rpc, JSON.parse(b.dataset.args));
    if (error) { b.disabled = false; return toast("Fail: " + error.message); }
    toast("Ho gaya."); route();
  };
};

const empty = (t) => `<div class="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-slate-500">${t}</div>`;
const btn = (label, rpc, args, cls) => `<button data-rpc="${rpc}" data-args='${JSON.stringify(args)}' class="${cls} text-white text-sm font-semibold px-4 py-2 rounded-lg">${label}</button>`;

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
      <div class="flex gap-2 items-start">${btn("Verify payment", "admin_verify_payment", { p_order_id: o.id }, "bg-brand hover:bg-brand-dark")}</div>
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
        ${btn("Approve", "admin_set_gig_status", { p_gig_id: g.id, p_status: "active" }, "bg-brand hover:bg-brand-dark")}
        ${btn("Reject", "admin_set_gig_status", { p_gig_id: g.id, p_status: "rejected" }, "bg-red-600 hover:bg-red-700")}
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
        ${btn("Paid", "admin_process_withdrawal", { p_tx_id: t.id, p_decision: "paid" }, "bg-brand hover:bg-brand-dark")}
        ${btn("Reject", "admin_process_withdrawal", { p_tx_id: t.id, p_decision: "rejected" }, "bg-red-600 hover:bg-red-700")}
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
        ${btn("Client ko refund", "admin_resolve_dispute", { p_dispute_id: d.id, p_outcome: "resolved_refund" }, "bg-slate-900 hover:bg-slate-700")}
        ${btn("Freelancer ko release", "admin_resolve_dispute", { p_dispute_id: d.id, p_outcome: "resolved_release" }, "bg-brand hover:bg-brand-dark")}
      </div>
    </div>`).join("") : empty("Koi open dispute nahi.");
}
