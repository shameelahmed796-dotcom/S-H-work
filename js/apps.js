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
