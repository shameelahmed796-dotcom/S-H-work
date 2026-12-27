'use strict';
let portDraft = null, otab = 'all', seen = new Set();

const orderRow = o => `<a class="card row" href="#/order/${esc(o.id)}" style="text-decoration:none;color:inherit">
  <div><b>${esc(o.gigs?.title || 'Order')}</b><div class="muted">${fdate(o.created_at)} · ${money(o.price_pkr)}</div></div>${badge(o.status, OSTATUS)}</a>`;

function profileBanner() {
  const s = me.profile_status || 'draft';
  const msg = {
    draft: 'Profile bharein aur admin approval ke liye bhejein. Approve hone ke baad hi service post kar sakte hain.',
    pending: 'Aap ki profile admin review mein hai. Approve hone par ye live ho jayegi.',
    approved: 'Aap ki profile live hai. Ab service post kar sakte hain.',
    rejected: 'Profile reject hui' + (me.profile_note ? ': ' + me.profile_note : '') + '. Sudhar kar dobara bhejein.'
  }[s];
  return `<div class="card banner ${s}">${badge(s, PSTATUS)}<span>${esc(msg)}</span>
    ${s !== 'approved' ? '<a class="btn sm" href="#/profile">Profile edit karein</a>' : ''}</div>`;
}

/* ---------- DASHBOARD (role ke mutabiq design) ---------- */
async function dashboard(my) {
  if (me.role === 'admin') return go('admin');
  await rpc('run_order_maintenance', {}).catch(() => {});
  const col = me.role === 'client' ? 'client_id' : 'freelancer_id';
  const [os, w] = await Promise.all([
    sb.from('orders').select('id,status,price_pkr,client_fee_pkr,created_at,gigs(title)').eq(col, me.id).order('created_at', { ascending: false }),
    sb.from('wallets').select('balance_pkr').eq('user_id', me.id).maybeSingle()
  ]);
  if (os.error) throw os.error;
  if (w.error) throw w.error;
  const l = os.data;
  const active = l.filter(o => ['awaiting_acceptance', 'in_progress', 'revision', 'delivered'].includes(o.status)).length;
  const done = l.filter(o => o.status === 'completed');
  const spent = done.reduce((s, o) => s + o.price_pkr + o.client_fee_pkr, 0);
  const earned = done.reduce((s, o) => s + o.price_pkr - fee(o.price_pkr), 0);
  const stats = me.role === 'client'
    ? [['Active orders', active], ['Mukammal', done.length], ['Total kharch', money(spent)]]
    : [['Active orders', active], ['Mukammal', done.length], ['Total kamai', money(earned)], ['Wallet balance', money(w.data?.balance_pkr || 0)]];

  const actions = me.role === 'client'
    ? [['#/', '🔎', 'Services dhoondein', 'Freelancers ki services dekhein'], ['#/orders', '📦', 'Mere orders', 'Order status aur chat'], ['#/profile', '👤', 'Profile', 'Apni details badlein']]
    : [['#/profile', '👤', 'Profile edit', 'Bio, skills, portfolio'], ['#/gigs/new', '➕', 'Nayi service', me.profile_status === 'approved' ? 'Service post karein' : 'Pehle profile approve ho'], ['#/gigs', '🧰', 'Meri services', 'Pause, resubmit, status'], ['#/wallet', '💰', 'Earnings', 'Withdrawal request']];

  view(`<section class="hero" style="min-height:180px;padding:28px">
      <div class="hero-copy"><span class="kicker">${me.role === 'client' ? 'Client' : 'Freelancer'} dashboard</span>
      <h1>Salam, ${esc(me.full_name || '')}</h1><p>Aap ka kaam, orders aur payments ek jagah.</p></div></section>
    ${me.role === 'freelancer' ? profileBanner() : ''}
    <div class="stats">${stats.map(([a, b]) => `<div class="card stat"><span class="muted">${a}</span><b>${b}</b></div>`).join('')}</div>
    <h2 class="sec">Quick actions</h2>
    <div class="catgrid">${actions.map(([h, i, t, s]) => `<a class="catcard" href="${h}"><span class="ci">${i}</span><b>${esc(t)}</b><small>${esc(s)}</small></a>`).join('')}</div>
    <h2 class="sec">Haal ke orders</h2>
    ${l.slice(0, 8).map(orderRow).join('') || '<div class="card muted">Abhi koi order nahi.</div>'}`, my);
}

/* ---------- PROFILE (create + edit + portfolio + admin review) ---------- */
function profilePage(my) {
  const isF = me.role === 'freelancer';
  if (isF && portDraft === null) portDraft = [...(Array.isArray(me.portfolio) ? me.portfolio : [])];
  if (!view(`<h1 class="h1">Profile</h1>
    ${isF ? profileBanner() : ''}
    <form id="pf" class="card">
      <h3>Basic info</h3>
      <div class="two">
        <div><label>Full name</label><input name="name" required maxlength="120" value="${esc(me.full_name || '')}"></div>
        ${isF ? `<div><label>Title</label><input name="title" maxlength="80" value="${esc(me.title || '')}" placeholder="Full-stack developer"></div>` : '<div></div>'}
      </div>
      ${isF ? `<label>Bio</label><textarea name="bio" rows="4" maxlength="800">${esc(me.bio || '')}</textarea>
      <div class="two">
        <div><label>Skills (comma se alag karein)</label><input name="skills" value="${esc((me.skills || []).join(', '))}" placeholder="React, SEO, Premiere"></div>
        <div><label>Languages</label><input name="languages" value="${esc((me.languages || []).join(', '))}" placeholder="Urdu, English"></div>
      </div>
      <div class="two">
        <div><label>Country</label><input name="country" value="${esc(me.country || 'Pakistan')}"></div>
        <div></div>
      </div>
      <div class="two">
        <div><label>Profile photo</label><input type="file" name="avatar" accept="image/*"></div>
        <div><label>Cover photo</label><input type="file" name="cover" accept="image/*"></div>
      </div>` : ''}
      <button class="btn" style="margin-top:10px">${isF ? 'Admin review ke liye bhejein' : 'Save karein'}</button>
    </form>
    ${isF ? `<div class="card"><h3>Portfolio</h3>
      <p class="muted">Apne kaam ki photos add karein (12 tak). Profile bhejne ke baad admin approval par live hongi.</p>
      <div class="port" id="pgrid"></div>
      <form id="addP" class="two" style="margin-top:14px">
        <div><label>Kaam ka naam</label><input name="title" required maxlength="80"></div>
        <div><label>Link (optional)</label><input name="link" type="url" placeholder="https://..."></div>
        <div><label>Image</label><input type="file" name="image" accept="image/*" required></div>
        <div style="align-self:end"><button class="btn sm">Portfolio mein add karein</button></div>
      </form></div>` : ''}
    <p class="muted center">Account settings, theme aur password <a href="#/settings">Settings</a> mein milenge.</p>`, my)) return;

  const drawPort = () => {
    $('#pgrid').innerHTML = portDraft.map((p, i) => `<div class="pcard"><img src="${esc(safeUrl(p.image))}" alt=""><b>${esc(p.title || '')}</b><button type="button" class="ghost sm" data-del="${i}">Hatayein</button></div>`).join('') || '<p class="muted">Abhi koi item nahi.</p>';
    $$('#pgrid [data-del]').forEach(b => b.onclick = () => { portDraft.splice(+b.dataset.del, 1); drawPort(); });
  };
  if (isF) drawPort();

  onSubmit('#pf', async fd => {
    if (!isF) {
      const { error } = await sb.from('users').update({ full_name: fd.get('name').trim() }).eq('id', me.id);
      if (error) throw error;
      await loadMe(); nav();
      return toast('Save ho gaya');
    }
    if (!portDraft.length) throw new Error('Kam az kam 1 portfolio item daalein');
    const av = fd.get('avatar'), cv = fd.get('cover');
    if (av?.size && !/^image\//.test(av.type)) throw new Error('Profile photo image honi chahiye');
    if (cv?.size && !/^image\//.test(cv.type)) throw new Error('Cover photo image honi chahiye');
    const avUp = av?.size ? await upload(av, 'avatar', C.MAX_IMG) : null;
    const cvUp = cv?.size ? await upload(cv, 'cover', C.MAX_IMG) : null;
    await sb.from('users').update({ full_name: fd.get('name').trim() }).eq('id', me.id);
    await rpc('submit_profile', {
      p_data: {
        title: fd.get('title').trim(), bio: fd.get('bio').trim(), country: fd.get('country').trim() || 'Pakistan',
        skills: splitList(fd.get('skills')), languages: splitList(fd.get('languages')),
        avatar_url: avUp?.url || me.avatar_url || null, cover_url: cvUp?.url || me.cover_url || null,
        portfolio: portDraft
      }
    });
    portDraft = null;
    await loadMe(); nav();
    toast('Profile admin review ke liye bhej di gayi');
    go('dashboard');
  });

  if (isF) onSubmit('#addP', async (fd, f) => {
    const file = fd.get('image');
    if (!file || !file.size || !/^image\//.test(file.type)) throw new Error('Portfolio ke liye image chunein');
    if (portDraft.length >= 12) throw new Error('Portfolio mein 12 items tak ki limit hai');
    const up = await upload(file, 'portfolio', C.MAX_IMG);
    portDraft.push({ title: fd.get('title').trim(), link: safeUrl(fd.get('link')), image: up.url });
    f.reset(); drawPort();
    toast('Item add ho gaya. Profile bhej kar review karwayein.');
  });

}

/* ---------- SETTINGS (profile icon -> here) ---------- */
function settingsPage(my) {
  const isF = me.role === 'freelancer', isC = me.role === 'client';
  const theme = localStorage.getItem('sh_theme') || 'system';
  if (!view(`<h1 class="h1">Settings</h1>
    <div class="sethead">${avatar(me.avatar_url, me.full_name)}
      <div><b>${esc(me.full_name || '')}</b><div class="muted">${me.role === 'admin' ? 'Admin' : isF ? 'Freelancer' : 'Client'}</div></div></div>

    <div class="setgroup">
      <div class="setgroup-title">Appearance</div>
      <div class="seg" id="themeSeg">
        <button type="button" data-t="light" class="${theme === 'light' ? 'on' : ''}">☀️ Light</button>
        <button type="button" data-t="dark" class="${theme === 'dark' ? 'on' : ''}">🌙 Dark</button>
        <button type="button" data-t="system" class="${theme === 'system' ? 'on' : ''}">🖥️ System</button>
      </div>
    </div>

    ${me.role === 'admin' ? '' : `<div class="setgroup">
      <div class="setgroup-title">Account</div>
      <a class="setitem" href="#/profile"><span class="ic">👤</span> Profile edit karein ${isF ? '(bio, skills, portfolio)' : '(naam)'}</a>
      ${isF ? `<a class="setitem" href="#/gigs"><span class="ic">🛠️</span> Meri services</a>` : ''}
      <a class="setitem" href="#/wallet"><span class="ic">💳</span> ${isF ? 'Earnings aur payout account' : 'Wallet aur deposit'}</a>
      <a class="setitem" href="#/orders"><span class="ic">📦</span> Orders</a>
    </div>`}

    <div class="setgroup">
      <div class="setgroup-title">Security</div>
      <form id="pw" class="setitem" style="flex-direction:column;align-items:stretch;gap:8px">
        <label>Naya password</label><input name="password" type="password" minlength="6" required placeholder="Kam az kam 6 characters" autocomplete="new-password">
        <button class="ghost sm" style="align-self:flex-start">Password update karein</button>
      </form>
    </div>

    <div class="setgroup">
      <button type="button" class="setitem danger" id="logoutBtn"><span class="ic">🚪</span> Log out</button>
    </div>`, my)) return;

  $$('#themeSeg button').forEach(b => b.onclick = () => {
    const t = b.dataset.t;
    localStorage.setItem('sh_theme', t);
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme');
    $$('#themeSeg button').forEach(x => x.classList.toggle('on', x === b));
  });
  onSubmit('#pw', async (fd, f) => {
    const { error } = await sb.auth.updateUser({ password: fd.get('password') });
    if (error) throw error;
    f.reset(); toast('Password badal gaya');
  });
  $('#logoutBtn').onclick = signOut;
}

/* ---------- SERVICES ---------- */
function newGig(my) {
  if (me.role !== 'freelancer') return view('<div class="card">Sirf freelancer service post kar sakta hai.</div>', my);
  if (me.profile_status !== 'approved') return view(`<h1 class="h1">Service post karein</h1>${profileBanner()}
    <div class="card muted">Service post karne se pehle profile admin approve kare.</div>`, my);
  if (!view(`<h1 class="h1">Nayi service post karein</h1>
    <p class="muted">Submit karte hi aap ki service live ho jayegi. Admin sirf policy todne par ise pause ya remove kar sakta hai.</p>
    <form id="gf" class="card">
      <label>Title</label><input name="title" required minlength="5" maxlength="120" placeholder="Main aap ki website 5 din mein banaunga">
      <div class="two">
        <div><label>Category</label><select name="category" required>${C.CATS.map(c => `<option>${esc(c.name)}</option>`).join('')}</select></div>
        <div><label>YouTube video (optional)</label><input name="video" type="url" placeholder="https://youtu.be/..."></div>
      </div>
      <label>Description</label><textarea name="description" rows="5" required minlength="20"></textarea>
      <div class="two">
        <div><label>Photos (1 se 5, sirf image)</label><input type="file" name="images" accept="image/*" multiple></div>
        <div><label>Files (koi bhi, 25MB tak, 5 tak)</label><input type="file" name="files" multiple></div>
      </div>
      <div class="pkgform">${C.PKG.map((n, i) => `<fieldset><legend>${n}</legend>
        <label>Price (PKR)</label><input name="p${i}" type="number" min="300" max="1000000" required>
        <label>Delivery (din)</label><input name="d${i}" type="number" min="1" max="60" required>
        <label>Revisions ${i === 2 ? '(khaali = unlimited)' : ''}</label><input name="r${i}" type="number" min="0" max="20" ${i < 2 ? 'required' : ''}>
        <label>Deliverables (har line ek)</label><textarea name="x${i}" rows="3" required></textarea></fieldset>`).join('')}</div>
      <button class="btn" style="margin-top:12px">Service publish karein</button>
    </form>`, my)) return;

  onSubmit('#gf', async fd => {
    const imgs = Array.from(fd.getAll('images')).filter(f => f.size).slice(0, 5);
    const files = Array.from(fd.getAll('files')).filter(f => f.size).slice(0, 5);
    if (!imgs.length) throw new Error('Kam az kam 1 photo daalein');
    if (imgs.some(f => !/^image\//.test(f.type))) throw new Error('Photos sirf image hon');
    const vid = (fd.get('video') || '').trim();
    if (vid && !safeUrl(vid)) throw new Error('Video link https:// se shuru hona chahiye');
    const packages = C.PKG.map((name, i) => ({
      name, price_pkr: Number(fd.get('p' + i)), delivery_days: Number(fd.get('d' + i)),
      revisions_limit: fd.get('r' + i) === '' ? null : Number(fd.get('r' + i)),
      deliverables: String(fd.get('x' + i)).split('\n').map(s => s.trim()).filter(Boolean)
    }));
    if (!(packages[0].price_pkr <= packages[1].price_pkr && packages[1].price_pkr <= packages[2].price_pkr)) throw new Error('Prices Basic ≤ Standard ≤ Premium honi chahiye');
    const images = [];
    for (const f of imgs) images.push((await upload(f, 'gigs', C.MAX_IMG)).url);
    const fl = [];
    for (const f of files) fl.push(await upload(f, 'gig-files', C.MAX_FILE));
    const { error } = await sb.from('gigs').insert({
      owner_id: me.id, title: fd.get('title').trim(), category: fd.get('category'),
      description: fd.get('description').trim(), price_pkr: packages[0].price_pkr, packages,
      images, files: fl, video_url: vid ? safeUrl(vid) : null, status: 'active'
    });
    if (error) throw error;
    toast('Service publish ho gayi.');
    go('gigs');
  });
}

async function myGigs(my) {
  const { data, error } = await sb.from('gigs').select('id,title,status,price_pkr,images,created_at').eq('owner_id', me.id).order('created_at', { ascending: false });
  if (error) throw error;
  if (!view(`<div class="row"><h1 class="h1">Meri services</h1><a class="btn" href="#/gigs/new">+ Nayi service</a></div>
    ${data.map(g => `<div class="card row">
      <div class="row start">${g.images?.[0] ? `<img class="thumb-sm" src="${esc(safeUrl(g.images[0]))}" alt="">` : `<div class="thumb-sm" style="${grad(g.id)}"></div>`}
        <div><a href="#/gig/${esc(g.id)}"><b>${esc(g.title)}</b></a><div class="muted">From ${money(g.price_pkr)} · ${fdate(g.created_at)}</div></div></div>
      <div class="row">${badge(g.status, GSTATUS)}
        ${g.status === 'active' ? `<button class="ghost sm" data-id="${esc(g.id)}" data-to="paused">Pause</button>` : ''}
        ${g.status === 'paused' ? `<button class="ghost sm" data-id="${esc(g.id)}" data-to="active">Dobara active karein</button>` : ''}
        ${g.status === 'rejected' ? `<span class="muted">Admin ne is service ko rok diya hai.</span>` : ''}
      </div></div>`).join('') || '<div class="card muted">Abhi koi service nahi.</div>'}`, my)) return;

  $$('[data-to]').forEach(b => b.onclick = () => run(b, async () => {
    const { data: d, error: er } = await sb.from('gigs').update({ status: b.dataset.to }).eq('id', b.dataset.id).select('id');
    if (er) throw er;
    if (!d?.length) throw new Error('Update nahi hua');
    toast('Ho gaya'); route();
  }));
}

/* ---------- ORDERS ---------- */
async function ordersList(my) {
  await rpc('run_order_maintenance', {}).catch(() => {});
  let q = sb.from('orders').select('id,status,price_pkr,created_at,gigs(title)').order('created_at', { ascending: false }).limit(200);
  if (me.role === 'client') q = q.eq('client_id', me.id);
  else if (me.role === 'freelancer') q = q.eq('freelancer_id', me.id);
  const { data, error } = await q;
  if (error) throw error;
  const tabs = { all: 'Sab', active: 'Active', done: 'Mukammal', issue: 'Dispute / refund' };
  const grp = { active: ['awaiting_acceptance', 'in_progress', 'revision', 'delivered'], done: ['completed'], issue: ['disputed', 'refunded', 'rejected', 'expired'] };
  const l = otab === 'all' ? data : data.filter(o => grp[otab].includes(o.status));
  if (!view(`<h1 class="h1">Orders</h1>
    <div class="chips">${Object.entries(tabs).map(([k, v]) => `<button class="chip ${otab === k ? 'on' : ''}" data-t="${k}">${v}</button>`).join('')}</div>
    ${l.map(orderRow).join('') || '<div class="card muted">Is tab mein koi order nahi.</div>'}`, my)) return;
  $$('[data-t]').forEach(b => b.onclick = () => { otab = b.dataset.t; route(); });
}

const msgHtml = (m, o) => {
  const mine = m.sender_id === me.id;
  const who = mine ? 'Aap' : m.sender_id === o.client_id ? 'Client' : 'Freelancer';
  return `<div class="msg ${mine ? 'me' : ''}"><small>${who} · ${new Date(m.created_at).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' })}</small>${esc(m.body)}</div>`;
};
function pushMsg(m, o) {
  if (seen.has(m.id)) return;
  seen.add(m.id);
  const b = $('#chat'); if (!b) return;
  b.insertAdjacentHTML('beforeend', msgHtml(m, o));
  b.scrollTop = b.scrollHeight;
}

async function orderPage(id, my) {
  const { data: o, error } = await sb.from('orders').select('*,gigs(title,category)').eq('id', id).maybeSingle();
  if (error) throw error;
  const isC = me.id === o?.client_id, isF = me.id === o?.freelancer_id, isA = me.role === 'admin';
  if (!o || !(isC || isF || isA)) return view('<div class="card">Order nahi mila ya aap ke paas access nahi.</div>', my);
  const [ms, rv, ds] = await Promise.all([
    sb.from('messages').select('id,sender_id,body,created_at').eq('order_id', id).order('created_at'),
    sb.from('reviews').select('rating,comment').eq('order_id', id).maybeSingle(),
    sb.from('disputes').select('reason,status,created_at').eq('order_id', id).order('created_at', { ascending: false }).limit(1)
  ]);
  const msgs = ms.data || [], review = rv.data, dispute = (ds.data || [])[0];
  const remaining = o.revisions_limit == null ? Infinity : o.revisions_limit - o.revisions_used;
  const chatOpen = (isC || isF) && !['completed', 'refunded', 'rejected', 'expired'].includes(o.status);
  const steps = ['Order + Payment', 'Accept', 'Kaam', 'Delivered', 'Mukammal'];
  const idx = { awaiting_acceptance: 0, in_progress: 1, revision: 1, delivered: 2, disputed: 2, completed: 3 }[o.status] ?? -1;

  let act = '';
  if (isC) {
    if (o.status === 'awaiting_acceptance') act = `<div class="note">Payment wallet se escrow mein hold ho chuki hai (${money(o.price_pkr + o.client_fee_pkr)}).
      Freelancer ke accept karne ka intezar hai. ${o.accept_due_at ? `${fdate(o.accept_due_at)} tak jawab na aaya to paisa khud wallet mein wapas aa jayega.` : ''}</div>`;
    if (o.status === 'delivered') act = `<h3>Kaam ready hai</h3><p>${link(o.deliverable_url, 'Delivery dekhein')}</p>
      <p class="muted">${fdate(o.decision_due_at)} tak accept ya revision maangein. Jawab na aaye to payment freelancer ko auto-release ho jayegi.</p>
      <button class="btn" id="accB" style="width:100%">Accept karke payment release karein</button>
      ${remaining > 0 ? `<form id="revF" style="margin-top:14px"><h3>Revision maangein ${remaining === Infinity ? '' : `(${remaining} baqi)`}</h3>
        <textarea name="why" rows="3" required minlength="10" placeholder="Kya change chahiye? (kam az kam 10 characters)"></textarea>
        <button class="ghost" style="width:100%">Revision request bhejein</button></form>`
        : '<p class="muted">Revision limit khatam ho chuki hai. Accept karein ya dispute kholein.</p>'}
      <form id="disF" style="margin-top:14px"><h3>Dispute / refund</h3>
        <textarea name="why" rows="3" required minlength="10" placeholder="Masla likhein. Admin dono taraf ki baat sun kar faisla karega."></textarea>
        <button class="danger" style="width:100%">Dispute kholein</button></form>`;
    if (o.status === 'completed' && !review) act = `<form id="rvF"><h3>Review dein</h3>
        <select name="rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)} (${n})</option>`).join('')}</select>
        <textarea name="comment" rows="3" maxlength="1000" placeholder="Apna tajurba (optional)"></textarea>
        <button class="dark" style="width:100%">Review submit karein</button></form>`;
  }
  if (isF) {
    if (o.status === 'awaiting_acceptance') act = `<div class="note">Client ne order diya hai aur payment escrow mein hold hai (${money(o.price_pkr)}, fee ke baad).</div>
      <button class="btn" id="accOrdB" style="width:100%;margin-top:8px">Order accept karein</button>
      <form id="decF" style="margin-top:14px"><label>Decline ki wajah (optional)</label><textarea name="why" rows="2"></textarea>
        <button class="danger" style="width:100%">Decline karein (client ko refund hoga)</button></form>`;
    if (['in_progress', 'revision'].includes(o.status)) act = `${o.status === 'revision' ? `<div class="note"><b>Client ki shikayat:</b> ${esc(o.rejection_reason || '')}<br>Deadline: ${fdate(o.revision_due_at)}</div>` : ''}
      <form id="delF"><h3>Kaam deliver karein</h3>
        <label>Deliverable link</label><input name="url" type="url" placeholder="Drive / Dropbox link">
        <label>ya file</label><input type="file" name="file">
        <button class="btn" style="width:100%;margin-top:10px">Deliver karein</button></form>`;
    if (o.status === 'delivered') act = `<div class="note">Client ke jawab ka intezar. ${fdate(o.decision_due_at)} tak jawab na aaya to payment aap ko chali jayegi.</div>`;
  }
  if (o.status === 'disputed') act += `<div class="note err-note"><b>Dispute khula hai.</b> ${esc(dispute?.reason || '')}<br>Escrow freeze hai. Admin faisla karega.</div>`;
  if (o.status === 'completed') act += '<div class="note ok-note">Order mukammal ho gaya.</div>';
  if (o.status === 'refunded') act += '<div class="note">Refund ho chuka hai.</div>';
  if (o.status === 'rejected') act += `<div class="note">Freelancer ne order decline kiya${o.rejection_reason ? ': ' + esc(o.rejection_reason) : ''}. Paisa wallet mein wapas aa gaya.</div>`;
  if (o.status === 'expired') act += '<div class="note">Freelancer ne waqt par jawab nahi diya. Paisa wallet mein wapas aa gaya.</div>';
  if (review) act += `<div class="card"><b>Review</b> <span class="rate">${stars(review.rating)}</span><p>${esc(review.comment || '')}</p></div>`;

  if (!view(`<a class="back" href="#/orders">← Orders</a>
  <div class="cols"><div>
    <div class="card"><div class="muted">Order ${esc(o.id.slice(0, 8))} · ${fdate(o.created_at)}</div>
      <h1 class="h1 sm">${esc(o.gigs?.title || '')}</h1>
      <div class="tl">${steps.map((s, i) => `<div class="${i <= idx ? 'on' : ''}">${s}</div>`).join('')}</div>
      <div class="kv"><span>Price</span><b>${money(o.price_pkr)}</b><span>Client fee (5%)</span><b>${money(o.client_fee_pkr)}</b><span>Freelancer fee (5%)</span><b>-${money(o.freelancer_fee_pkr)}</b><span>Revisions</span><b>${o.revisions_used}/${o.revisions_limit ?? '∞'}</b></div>
      <h3>Requirements</h3><p class="pre">${esc(o.requirements || '')}</p>
      ${o.deliverable_url ? `<p><b>Deliverable:</b> ${link(o.deliverable_url, 'Link kholein')}</p>` : ''}
      ${badge(o.status, OSTATUS)}
    </div>
    <div class="card">${act || '<p class="muted">Abhi koi action baqi nahi.</p>'}</div>
  </div>
  <div class="card chatcard"><h3>Chat</h3>
    <div class="chat" id="chat">${msgs.map(m => msgHtml(m, o)).join('')}</div>
    ${chatOpen ? `<form id="chatF" class="row chatin"><input name="body" maxlength="2000" required placeholder="Message likhein..."><button class="btn">Send</button></form><p class="muted">Phone, email ya social links share karna mana hai.</p>`
      : '<p class="muted">Is order ki chat band hai.</p>'}
  </div></div>`, my)) return;

  seen = new Set(msgs.map(m => m.id));
  const box = $('#chat'); if (box) box.scrollTop = box.scrollHeight;

  onClick('#accOrdB', async () => {
    if (!confirm('Order accept karein? Aap kaam shuru karne ke zimmedar honge.')) return;
    await rpc('accept_order', { p_order_id: id });
    toast('Order accept ho gaya'); route();
  });
  onSubmit('#decF', async fd => {
    if (!confirm('Order decline karein? Client ko poora paisa refund ho jayega.')) return;
    await rpc('decline_order', { p_order_id: id, p_reason: fd.get('why').trim() });
    toast('Order decline ho gaya, client ko refund ho gaya'); route();
  });
  onSubmit('#delF', async fd => {
    let url = safeUrl(fd.get('url'));
    const file = fd.get('file');
    if (!url && file?.size) url = (await upload(file, 'deliveries', C.MAX_FILE)).url;
    if (!url) throw new Error('Link ya file mein se ek dein');
    await rpc('mark_delivered', { p_order_id: id, p_deliverable_url: url });
    toast('Delivery bhej di gayi'); route();
  });
  onClick('#accB', async () => {
    if (!confirm('Accept karne par payment freelancer ko chali jayegi. Pakka?')) return;
    await rpc('accept_delivery', { p_order_id: id });
    toast('Order mukammal ho gaya'); route();
  });
  onSubmit('#revF', async fd => { await rpc('reject_delivery', { p_order_id: id, p_problem: fd.get('why').trim() }); toast('Revision request bhej di gayi'); route(); });
  onSubmit('#disF', async fd => {
    if (!confirm('Dispute kholne par escrow freeze ho jayega. Pakka?')) return;
    await rpc('open_dispute', { p_order_id: id, p_reason: fd.get('why').trim() });
    toast('Dispute khul gaya'); route();
  });
  onSubmit('#rvF', async fd => { await rpc('submit_review', { p_order_id: id, p_rating: Number(fd.get('rating')), p_comment: fd.get('comment') || '' }); toast('Review submit ho gaya. Shukriya!'); route(); });
  onSubmit('#chatF', async (fd, f) => {
    const body = fd.get('body').trim();
    if (!body) return;
    if (CONTACT.test(body)) throw new Error('Phone, email ya social link share karna mana hai.');
    const { error: er } = await sb.from('messages').insert({ order_id: id, sender_id: me.id, body });
    if (er) throw er;
    f.reset();
  });

  closeChat();
  chan = sb.channel('order-' + id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'order_id=eq.' + id }, p => pushMsg(p.new, o))
    .subscribe();
}

/* ---------- WALLET ---------- */
async function wallet(my) {
  const uid = me.id;
  const [w, tx, pay, dep, pout] = await Promise.all([
    sb.from('wallets').select('balance_pkr').eq('user_id', uid).maybeSingle(),
    sb.from('transactions').select('id,type,amount_pkr,status,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(60),
    sb.from('payment_accounts').select('id,name,kind,account_title,account_number,iban,instructions').eq('is_active', true).order('sort_order'),
    sb.from('deposit_requests').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(20),
    sb.from('payout_accounts').select('id,provider,account_title,account_number').eq('user_id', uid)
  ]);
  for (const r of [w, tx, pay, dep, pout]) if (r.error) throw r.error;

  const bal = Number(w.data?.balance_pkr || 0);
  const canWithdraw = bal >= C.MIN_W;
  const TXT = { deposit: 'Deposit', escrow_hold: 'Order hold (escrow)', earning: 'Order payment', refund: 'Refund', withdrawal: 'Withdrawal', fee: 'Fee', adjustment: 'Adjustment' };
  const NEG = new Set(['withdrawal', 'escrow_hold']);
  const DSTAT = { pending: ['Review mein', 'amber'], approved: ['Approved', 'green'], rejected: ['Rejected', 'red'] };
  const accounts = pay.data || [];
  const payouts = pout.data || [];

  const txRows = (tx.data || []).map(t => `<tr><td>${TXT[t.type] || esc(t.type)}<div class="muted">${fdate(t.created_at)}</div></td><td>${esc(t.status)}</td>
    <td class="r ${NEG.has(t.type) ? 'neg' : 'pos'}">${NEG.has(t.type) ? '-' : '+'}${money(t.amount_pkr)}</td></tr>`).join('')
    || '<tr><td class="muted">Abhi koi transaction nahi.</td></tr>';
  const depRows = (dep.data || []).map(d => `<tr><td>${money(d.amount_pkr)}<div class="muted">${fdate(d.created_at)}</div></td>
    <td>${badge(d.status, DSTAT)}${d.admin_note ? `<div class="muted">${esc(d.admin_note)}</div>` : ''}</td></tr>`).join('')
    || '<tr><td class="muted">Abhi koi deposit request nahi.</td></tr>';
  const accList = accounts.map(a => `<li><b>${esc(a.name)}</b> (${a.kind === 'wallet' ? 'Wallet' : 'Bank'}): ${esc(a.account_title || '')} ${esc(a.account_number || '')}${a.iban ? ' · IBAN ' + esc(a.iban) : ''}${a.instructions ? `<div class="muted">${esc(a.instructions)}</div>` : ''}</li>`).join('');
  const accOpts = accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  const provOpts = accounts.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('');
  const payOpts = payouts.map(p => `<option value="${esc(p.id)}">${esc(p.provider)} · ${esc(p.account_number)}</option>`).join('');

  if (!view(`<h1 class="h1">${me.role === 'freelancer' ? 'Earnings' : 'Wallet'}</h1>
  <div class="cols">
    <div class="card"><div class="muted">Available balance</div><div class="big">${money(bal)}</div>
      <h3 style="margin-top:16px">Transactions</h3>
      <table class="tbl">${txRows}</table>
    </div>
    <div class="card"><h3>Deposit karein</h3>
      <p class="muted">Neeche diye gaye account par paise bhejein, phir form bharein. Admin verify karke wallet mein add karega.</p>
      ${accounts.length ? `<ul style="padding-left:18px">${accList}</ul>
      <form id="depF">
        <label>Amount (PKR 500 se 1,000,000)</label><input name="amount" type="number" min="500" max="1000000" step="1" required>
        <label>Kis account par paise bheje</label><select name="account" required><option value="">Chunein</option>${accOpts}</select>
        <label>Aapka bank / wallet</label><input name="sender_bank" required maxlength="60" placeholder="Jaise HBL, Easypaisa">
        <label>Aapka IBAN (PK se shuru)</label><input name="sender_iban" required maxlength="34" placeholder="PK00XXXX0000000000000000">
        <label>Transaction ID</label><input name="txn_id" required minlength="4" maxlength="100">
        <label>Receipt screenshot (image ya PDF)</label><input name="receipt" type="file" accept="image/*,application/pdf" required>
        <button class="btn" style="width:100%;margin-top:8px">Deposit request bhejein</button>
      </form>` : '<p class="muted">Admin ne abhi koi bank ya wallet add nahi kiya.</p>'}
      <h3 style="margin-top:20px">Meri deposit requests</h3>
      <table class="tbl">${depRows}</table>
    </div>
  </div>
  <div class="cols" style="margin-top:16px">
    <div class="card"><h3>Withdrawal</h3>
      ${payouts.length ? `<form id="wdF">
        <label>Amount (kam az kam ${money(C.MIN_W)})</label><input name="amount" type="number" min="${C.MIN_W}" max="${bal}" step="1" required ${canWithdraw ? '' : 'disabled'}>
        <label>Payout account</label><select name="payout" required ${canWithdraw ? '' : 'disabled'}>${payOpts}</select>
        <button class="btn" style="width:100%;margin-top:8px" ${canWithdraw ? '' : 'disabled'}>Withdrawal request</button>
        ${canWithdraw ? '' : `<p class="muted">Balance ${money(C.MIN_W)} se kam hai.</p>`}
      </form>` : '<p class="muted">Pehle neeche payout account add karein.</p>'}
    </div>
    <div class="card"><h3>Payout account add karein</h3>
      <form id="paF">
        <label>Bank / wallet</label><select name="provider" required><option value="">Chunein</option>${provOpts}</select>
        <label>Account title (naam)</label><input name="account_title" required maxlength="80">
        <label>Account number / IBAN</label><input name="account_number" required minlength="8" maxlength="34">
        <button class="btn" style="width:100%;margin-top:8px">Account save karein</button>
      </form>
    </div>
  </div>`, my)) return;

  onSubmit('#depF', async fd => {
    const file = fd.get('receipt');
    if (!file || !file.size) throw new Error('Receipt screenshot upload karein');
    if (file.size > C.MAX_IMG) throw new Error('Receipt 5MB se chhoti honi chahiye');
    if (!/^image\/|^application\/pdf$/.test(file.type)) throw new Error('Receipt sirf image ya PDF ho sakti hai');
    const ext = ((file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin').slice(0, 8);
    const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await sb.storage.from('receipts').upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw up.error;
    await rpc('request_deposit', {
      p_account_id: fd.get('account'),
      p_amount: Number(fd.get('amount')),
      p_txn_id: fd.get('txn_id').trim(),
      p_proof_path: path,
      p_sender_bank: fd.get('sender_bank').trim(),
      p_sender_iban: fd.get('sender_iban').trim()
    });
    toast('Deposit request bhej di gayi. Admin verify karega.');
    route();
  });

  onSubmit('#wdF', async fd => {
    const amount = Number(fd.get('amount'));
    if (amount < C.MIN_W) throw new Error('Minimum withdrawal ' + money(C.MIN_W));
    if (amount > bal) throw new Error('Balance se zyada withdrawal nahi ho sakti');
    await rpc('request_withdrawal_to_account', { p_amount: amount, p_payout_account_id: fd.get('payout') });
    toast('Withdrawal request bhej di gayi');
    route();
  });

  onSubmit('#paF', async fd => {
    await rpc('add_payout_account', {
      p_provider: fd.get('provider'),
      p_account_title: fd.get('account_title').trim(),
      p_account_number: fd.get('account_number').trim()
    });
    toast('Payout account save ho gaya');
    route();
  });
}
