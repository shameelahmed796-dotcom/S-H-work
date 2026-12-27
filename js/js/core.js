'use strict';
const C = window.SH;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => 'PKR ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
const fdate = d => (d ? new Date(d).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const link = (u, t) => (safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : '');
const fee = p => Math.round(p * C.FEE);
const splitList = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
const GR = ['#065f46,#10b981', '#1e3a8a,#60a5fa', '#7e22ce,#c084fc', '#92400e,#fbbf24', '#9d174d,#f472b6', '#0f766e,#5eead4'];
const grad = s => { const h = [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0); const [a, b] = GR[h % GR.length].split(','); return `background:linear-gradient(135deg,${a},${b})`; };
const initials = n => String(n || 'U').split(' ').map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
const avatar = (url, name, cls = '') => (safeUrl(url) ? `<img class="av ${cls}" src="${esc(safeUrl(url))}" alt="">` : `<span class="av ${cls}">${esc(initials(name))}</span>`);
const stars = r => '★'.repeat(Math.round(r)) + '☆'.repeat(Math.max(0, 5 - Math.round(r)));
const level = s => { const c = s?.completed_orders || 0, r = Number(s?.avg_rating || 0); return c >= 50 && r >= 4.7 ? 'Top Rated' : c >= 10 && r >= 4.5 ? 'Level 2' : 'Rising Talent'; };
const CONTACT = /([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})|((\+?\d[\s().-]?){10,})|(whatsapp|wa\.me|telegram|t\.me|instagram\.com|facebook\.com)/i;
const GSTATUS = { pending: ['Admin approval pending', 'amber'], active: ['Live', 'green'], paused: ['Paused', 'gray'], rejected: ['Rejected', 'red'] };
const OSTATUS = { awaiting_acceptance: ['Freelancer ke jawab ka intezar', 'amber'], payment_review: ['Payment verify ho rahi hai', 'amber'], in_progress: ['Kaam chal raha hai', 'blue'], revision: ['Revision', 'amber'], delivered: ['Delivered', 'blue'], disputed: ['Dispute', 'red'], completed: ['Mukammal', 'green'], refunded: ['Refund', 'gray'], rejected: ['Rejected', 'red'], expired: ['Time khatam, refund ho gaya', 'gray'] };
const PSTATUS = { draft: ['Draft', 'gray'], pending: ['Review mein', 'amber'], approved: ['Approved', 'green'], rejected: ['Rejected', 'red'] };
const badge = (k, map) => { const [t, c] = map[k] || [k, 'gray']; return `<span class="badge b-${c}">${esc(t)}</span>`; };

let sb = null, me = null, rid = 0, booted = false, lastUid = null, chan = null;

function friendly(e) {
  const m = e?.message || String(e);
  if (/could not find the function|does not exist/i.test(m)) return 'Database function missing hai. SQL patch chalayein. (' + m + ')';
  if (/row-level security|permission denied/i.test(m)) return 'Ye kaam aap ki permission mein nahi hai.';
  return m;
}
function toast(m, bad) {
  const t = $('#toast');
  t.textContent = typeof m === 'string' ? m : friendly(m);
  t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.className = ''; }, bad ? 5000 : 3000);
}
async function run(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) { console.error(e); toast(e, true); }
  finally { if (btn) btn.disabled = false; }
}
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw error; return data; }
function onSubmit(sel, fn) {
  const f = $(sel); if (!f) return;
  f.onsubmit = e => { e.preventDefault(); run(e.submitter || f.querySelector('button'), () => fn(new FormData(f), f)); };
}
function onClick(sel, fn) { const b = $(sel); if (b) b.onclick = () => run(b, fn); }
async function upload(file, folder, max = C.MAX_FILE) {
  if (!file || !file.size) return null;
  if (file.size > max) throw new Error(`"${file.name}" ${Math.round(max / 1048576)}MB se badi hai`);
  const ext = ((file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin').slice(0, 8);
  const path = `${me.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw error;
  return { url: sb.storage.from('media').getPublicUrl(path).data.publicUrl, name: file.name, type: file.type || '', size: file.size };
}

const view = (html, my) => { if (my !== rid) return false; $('#app').innerHTML = html; window.scrollTo(0, 0); return true; };
function go(h) { const t = '#/' + h; if (location.hash === t) route(); else location.hash = t; }
function closeChat() { if (chan) { sb.removeChannel(chan); chan = null; } }

async function loadMe() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { me = null; return; }
  const cols = 'id,full_name,role,role_set,profile_status,profile_note,title,bio,skills,languages,country,avatar_url,cover_url,portfolio';
  let { data, error } = await sb.from('users').select(cols).eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  if (!data) {
    const m = session.user.user_metadata || {};
    const role = m.role === 'freelancer' ? 'freelancer' : 'client';
    const ins = await sb.from('users').insert({ id: session.user.id, email: session.user.email, full_name: m.full_name || 'User', role, role_set: true }).select(cols).single();
    if (ins.error) throw ins.error;
    data = ins.data;
  }
  me = { skills: [], languages: [], portfolio: [], ...data };
}

function nav() {
  const L = (h, t) => `<a href="#/${h}">${t}</a>`;
  if (!me) { $('#nav').innerHTML = L('', 'Services') + L('login', 'Log in') + '<a class="btn sm" href="#/join">Join</a>'; return; }
  const links = me.role === 'admin' ? L('admin', 'Admin')
    : me.role === 'freelancer' ? L('', 'Services') + L('dashboard', 'Dashboard') + L('gigs', 'Meri services') + L('orders', 'Orders') + L('wallet', 'Earnings')
    : L('', 'Services') + L('dashboard', 'Dashboard') + L('orders', 'Orders') + L('wallet', 'Wallet');
  $('#nav').innerHTML = `${links}<div class="pmenu" id="pmenu">
    <button type="button" class="pmbtn" id="pmBtn" aria-haspopup="true" aria-expanded="false">${avatar(me.avatar_url, me.full_name, 'av-sm')}</button>
    <div class="pmdrop" id="pmDrop" role="menu">
      <div class="pmname">${esc(me.full_name || '')}</div>
      ${me.role === 'admin' ? '' : `<a href="#/profile" role="menuitem">👤 Profile</a>`}
      <button type="button" class="pmitem" id="logout" role="menuitem">🚪 Log out</button>
    </div></div>`;
  const btn = $('#pmBtn'), drop = $('#pmDrop');
  btn.onclick = e => { e.stopPropagation(); const open = drop.classList.toggle('open'); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); };
  $('#logout').onclick = signOut;
}
async function signOut() {
  await run(null, () => sb.auth.signOut());
  me = null; lastUid = null; location.hash = '#/'; route();
}

/* ---------- Auth pages (email + 6 digit code) ---------- */
function join(my) {
  if (me) return go('');
  if (!view(`<section class="auth"><aside class="auth-art"><div class="floaters" aria-hidden="true"><span style="--d:0s">💻</span><span style="--d:1s">🎨</span><span style="--d:.5s">🎬</span><span style="--d:1.6s">✍️</span></div>
      <span class="kicker">SH Works</span><h2 style="margin-top:18px">Apna kaam ya apni service, ek jagah.</h2>
      <p>Freelancer profile aur services banata hai, admin approve karta hai. Client payment escrow mein dalta hai, aur kaam approve hone par release hoti hai.</p></aside>
    <div><h1 class="h1">Account banayein</h1>
      <div class="roles">
        <label class="rolecard"><input type="radio" name="role" value="client" checked><b>Main client hun</b><span>Services kharidna chahta hun</span></label>
        <label class="rolecard"><input type="radio" name="role" value="freelancer"><b>Main freelancer hun</b><span>Apni services bechna chahta hun</span></label>
      </div>
      <form id="joinF" class="card">
        <label>Full name</label><input name="name" required maxlength="120" autocomplete="name">
        <label>Email</label><input name="email" type="email" required autocomplete="email">
        <label>Password (kam az kam 6)</label><input name="password" type="password" required minlength="6" autocomplete="new-password">
        <label class="chk"><input type="checkbox" required> Main terms aur fees (5% + 5%) se agree karta hun</label>
        <button class="btn" style="width:100%">Code bhejein</button>
      </form>
      <p class="muted">Pehle se account hai? <a href="#/login">Log in</a></p></div></section>`, my)) return;
  onSubmit('#joinF', async fd => {
    const email = fd.get('email').trim();
    const role = document.querySelector('input[name=role]:checked').value;
    const { data, error } = await sb.auth.signUp({ email, password: fd.get('password'), options: { data: { full_name: fd.get('name').trim(), role } } });
    if (error) throw error;
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) throw new Error('Ye email pehle se registered hai. Log in karein.');
    if (data.session) { await loadMe(); return go(''); }
    sessionStorage.setItem('pendingEmail', email);
    go('verify');
  });
}

function login(my) {
  if (me) return go('');
  if (!view(`<section class="narrow"><div class="card"><h1 class="h1 sm">Log in</h1>
    <form id="loginF"><label>Email</label><input name="email" type="email" required autocomplete="email">
    <label>Password</label><input name="password" type="password" required autocomplete="current-password">
    <button class="btn" style="width:100%;margin-top:10px">Log in</button></form>
    <p class="muted"><a href="#/verify">Email verify karni hai? Code yahan daalein</a></p></div>
    <p class="muted center">Account nahi hai? <a href="#/join">Join karein</a></p></section>`, my)) return;
  onSubmit('#loginF', async fd => {
    const email = fd.get('email').trim();
    const { error } = await sb.auth.signInWithPassword({ email, password: fd.get('password') });
    if (error) {
      if (/not confirmed/i.test(error.message)) { sessionStorage.setItem('pendingEmail', email); go('verify'); return; }
      throw error;
    }
    await loadMe(); go('');
  });
}

function verify(my) {
  const email = sessionStorage.getItem('pendingEmail') || '';
  if (!view(`<section class="narrow"><div class="card"><h1 class="h1 sm">Email verify karein</h1>
    <p class="muted">Email par 6 digit ka code bheja gaya hai. Inbox aur spam dono dekhein.</p>
    <form id="vF"><label>Email</label><input name="email" type="email" required value="${esc(email)}">
    <label>Verification code</label><input name="token" class="codebox" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" required autocomplete="one-time-code" placeholder="------">
    <button class="btn" style="width:100%">Verify karke account khol dein</button></form>
    <button class="ghost" id="resend" style="width:100%;margin-top:10px">Code dobara bhejein</button></div></section>`, my)) return;
  onSubmit('#vF', async fd => {
    const { data, error } = await sb.auth.verifyOtp({ email: fd.get('email').trim(), token: fd.get('token').trim(), type: 'signup' });
    if (error) throw error;
    sessionStorage.removeItem('pendingEmail');
    if (!data.session) throw new Error('Verify ho gaya. Ab log in karein.');
    await loadMe(); toast('Account tayyar hai'); go('');
  });
  onClick('#resend', async () => {
    const e = $('#vF [name=email]').value.trim();
    if (!e) throw new Error('Pehle email likhein');
    const { error } = await sb.auth.resend({ type: 'signup', email: e });
    if (error) throw error;
    toast('Naya code bhej diya gaya');
  });
}

function chooseRole(my) {
  if (!me) return go('login');
  if (!view(`<section class="narrow"><div class="card"><h1 class="h1 sm">Aap kaun hain?</h1>
    <p class="muted">Ek dafa chunne ke baad role badla nahi jata.</p>
    <div class="roles" style="grid-template-columns:1fr">
      <button class="rolebtn" data-r="client"><b>Main client hun</b><span>Services kharidna chahta hun</span></button>
      <button class="rolebtn" data-r="freelancer"><b>Main freelancer hun</b><span>Apni services bechna chahta hun</span></button>
    </div></div></section>`, my)) return;
  $$('.rolebtn').forEach(b => b.onclick = () => run(b, async () => {
    await rpc('set_initial_role', { p_role: b.dataset.r });
    await loadMe(); go('');
  }));
}

/* ---------- Router ---------- */
const PROTECTED = ['dashboard', 'profile', 'gigs', 'orders', 'order', 'wallet', 'admin'];
async function route() {
  const my = ++rid; closeChat(); nav();
  if (/access_token=|error_description=/.test(location.hash)) history.replaceState(null, '', location.pathname + '#/');
  const raw = (location.hash || '#/').replace(/^#\/?/, '');
  const [pathPart, qs = ''] = raw.split('?');
  const p = pathPart.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  const q = new URLSearchParams(qs);
  const head = p[0] || '';
  $('#app').innerHTML = '<div class="loader">Loading…</div>';
  try {
    if (me && me.role_set === false && head !== 'choose-role') return go('choose-role');
    if (!me && PROTECTED.includes(head)) return go('login');
    const routes = {
      '': () => home(q, my), join: () => join(my), login: () => login(my), verify: () => verify(my),
      'choose-role': () => chooseRole(my), gig: () => gigPage(p[1], my), store: () => storePage(p[1], my),
      dashboard: () => dashboard(my), profile: () => profilePage(my),
      gigs: () => (p[1] === 'new' ? newGig(my) : myGigs(my)),
      orders: () => ordersList(my), order: () => orderPage(p[1], my), wallet: () => wallet(my),
      admin: () => adminPage(p[1] || 'profiles', my)
    };
    const fn = routes[head];
    if (!fn) return view('<div class="card">Page nahi mila. <a href="#/">Home</a></div>', my);
    await fn();
  } catch (e) {
    console.error(e);
    view(`<div class="card err"><b>Error:</b> ${esc(friendly(e))}</div>`, my);
  }
}

/* ---------- Global actions (admin buttons) ---------- */
document.addEventListener('click', e => {
  if (!e.target.closest('#pmenu')) { const d = $('#pmDrop'); if (d) d.classList.remove('open'); }
  const b = e.target.closest('[data-rpc]'); if (!b) return;
  if (b.dataset.confirm && !confirm(b.dataset.confirm)) return;
  e.preventDefault();
  run(b, async () => {
    await rpc(b.dataset.rpc, JSON.parse(b.dataset.args || '{}'));
    toast(b.dataset.ok || 'Ho gaya');
    route();
  });
});

/* ---------- Boot ---------- */
async function boot() {
  $('#yr').textContent = new Date().getFullYear();
  $('#search').onsubmit = e => { e.preventDefault(); go('?q=' + encodeURIComponent($('#q').value.trim())); };
  try {
    if (!window.supabase?.createClient) throw new Error('Supabase library load nahi hui. Internet check karein.');
    sb = window.supabase.createClient(C.URL, C.KEY);
    await loadMe();
    lastUid = (await sb.auth.getSession()).data.session?.user?.id ?? null;
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="card err"><b>Connect nahi ho paya:</b> ${esc(friendly(e))}</div>`;
    return;
  }
  booted = true;
  sb.auth.onAuthStateChange((evt, session) => setTimeout(async () => {
    if (!booted) return;
    const uid = session?.user?.id ?? null;
    if (uid === lastUid) return;
    lastUid = uid;
    try { await loadMe(); } catch (e) { console.error(e); }
    route();
  }, 0));
  route();
}
document.addEventListener('DOMContentLoaded', boot);
window.addEventListener('hashchange', route);
