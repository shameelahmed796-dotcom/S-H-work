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
      // Users row trigger ke zariye ban jati hai (raw_user_meta_data se)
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
