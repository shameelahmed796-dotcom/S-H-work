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
