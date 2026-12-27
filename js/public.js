'use strict';
const F = { q: '', cat: '', min: '', max: '', days: '', sort: 'new' };

const gigCard = g => `<a class="gcard" href="#/gig/${esc(g.id)}">
  <div class="gthumb" style="${g.images?.[0] ? `background-image:url('${esc(safeUrl(g.images[0]))}')` : grad(g.id)}"><span class="gcat">${esc(g.category)}</span></div>
  <div class="gbody">
    <div class="gseller">${avatar(g.users?.avatar_url, g.users?.full_name, 'sm')}<span>${esc(g.users?.full_name || '')}</span><span class="lvl">${esc(g.level || '')}</span></div>
    <h3>${esc(g.title)}</h3>
    <div class="gfoot"><span class="rate">${g.rc ? '★ ' + g.rating.toFixed(1) + ' (' + g.rc + ')' : '<span class="muted">Naya</span>'}</span><span class="muted">From <b>${money(g.price_pkr)}</b></span></div>
  </div></a>`;

async function loadGigs() {
  const { data, error } = await sb.from('gigs')
    .select('id,owner_id,title,category,price_pkr,packages,images,created_at,users!gigs_owner_id_fkey(full_name,avatar_url,title)')
    .eq('status', 'active').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  const ids = data.map(g => g.id), owners = [...new Set(data.map(g => g.owner_id))];
  const [rv, st] = await Promise.all([
    ids.length ? sb.from('reviews').select('gig_id,rating').in('gig_id', ids) : { data: [] },
    owners.length ? sb.from('seller_stats').select('*').in('freelancer_id', owners) : { data: [] }
  ]);
  const rm = {}, sm = {};
  (rv.data || []).forEach(r => (rm[r.gig_id] ||= []).push(r.rating));
  (st.data || []).forEach(s => { sm[s.freelancer_id] = s; });
  return data.map(g => {
    const rs = rm[g.id] || [];
    return { ...g, rc: rs.length, rating: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0, level: level(sm[g.owner_id]), days: g.packages?.[0]?.delivery_days ?? 99 };
  });
}

async function home(params, my) {
  F.q = params.get('q') || ''; F.cat = params.get('cat') || '';
  const gigs = await loadGigs();
  if (!view(`<section class="hero">
      <div class="hero-copy"><span class="kicker">Pakistan ka freelance marketplace</span>
        <h1>Har kaam ke liye <span>behtareen</span> Pakistani freelancer</h1>
        <p>Web, design, video aur writing. Har freelancer ki apni profile aur portfolio, aur payment escrow mein mehfooz.</p>
        <form id="heroSearch" class="hsearch"><input name="q" placeholder="Kya chahiye? (logo, website, reels...)" value="${esc(F.q)}"><button class="btn sm">Dhoondein</button></form>
      </div>
      <div class="floaters" aria-hidden="true"><span style="--d:0s">💻</span><span style="--d:1.2s">🎨</span><span style="--d:.6s">🎬</span><span style="--d:1.8s">✍️</span></div>
    </section>
    <h2 class="sec">Categories</h2>
    <div class="catgrid">${C.CATS.map(c => `<a class="catcard ${F.cat === c.name ? 'on' : ''}" href="#/?cat=${encodeURIComponent(c.name)}"><span class="ci">${c.icon}</span><b>${esc(c.name)}</b><small>${gigs.filter(g => g.category === c.name).length} services</small></a>`).join('')}</div>
    <h2 class="sec">Services</h2>
    <div class="filters card">
      <input id="fmin" type="number" min="0" placeholder="Min PKR" value="${esc(F.min)}">
      <input id="fmax" type="number" min="0" placeholder="Max PKR" value="${esc(F.max)}">
      <select id="fdays"><option value="">Delivery: koi bhi</option>${[1, 3, 7].map(d => `<option value="${d}" ${String(F.days) === String(d) ? 'selected' : ''}>${d} din tak</option>`).join('')}</select>
      <select id="fsort">${[['new', 'Naye pehle'], ['low', 'Price: kam se zyada'], ['high', 'Price: zyada se kam'], ['rating', 'Top rated']].map(([v, t]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    </div>
    <p class="muted" id="count"></p><div class="grid" id="grid"></div>`, my)) return;

  const draw = () => {
    const q = F.q.trim().toLowerCase();
    let l = gigs.filter(g => (!F.cat || g.category === F.cat)
      && (!q || g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q))
      && (!F.min || g.price_pkr >= +F.min) && (!F.max || g.price_pkr <= +F.max) && (!F.days || g.days <= +F.days));
    if (F.sort === 'low') l = [...l].sort((a, b) => a.price_pkr - b.price_pkr);
    if (F.sort === 'high') l = [...l].sort((a, b) => b.price_pkr - a.price_pkr);
    if (F.sort === 'rating') l = [...l].sort((a, b) => b.rating - a.rating || b.rc - a.rc);
    $('#count').textContent = l.length + ' services';
    $('#grid').innerHTML = l.length ? l.map(gigCard).join('') : '<div class="card muted">Koi service match nahi karti. Filter badal kar dekhein.</div>';
  };
  $('#fmin').oninput = e => { F.min = e.target.value; draw(); };
  $('#fmax').oninput = e => { F.max = e.target.value; draw(); };
  $('#fdays').onchange = e => { F.days = e.target.value; draw(); };
  $('#fsort').onchange = e => { F.sort = e.target.value; draw(); };
  onSubmit('#heroSearch', fd => go('?q=' + encodeURIComponent(fd.get('q').trim())));
  draw();
}

async function gigPage(id, my) {
  const { data: g, error } = await sb.from('gigs').select('*,users!gigs_owner_id_fkey(id,full_name,avatar_url,title)').eq('id', id).maybeSingle();
  if (error) throw error;
  const isOwner = !!me && me.id === g?.owner_id;
  if (!g || (g.status !== 'active' && !isOwner && me?.role !== 'admin')) return view('<div class="card">Ye service available nahi hai.</div>', my);
  const [rv, st] = await Promise.all([
    sb.from('reviews').select('rating,comment,created_at,users!reviews_client_id_fkey(full_name)').eq('gig_id', id).order('created_at', { ascending: false }).limit(30),
    sb.from('seller_stats').select('*').eq('freelancer_id', g.owner_id).maybeSingle()
  ]);
  const revs = rv.data || [], stats = st.data, pk = Array.isArray(g.packages) ? g.packages : [];
  const imgs = g.images || [], files = Array.isArray(g.files) ? g.files : [];
  const yt = (safeUrl(g.video_url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/) || [])[1];
  const avg = revs.length ? revs.reduce((a, r) => a + r.rating, 0) / revs.length : 0;
  const canOrder = me?.role === 'client' && g.status === 'active';
  const media = `<div class="gallery">${yt ? `<iframe src="https://www.youtube.com/embed/${yt}" allowfullscreen loading="lazy"></iframe>`
    : imgs[0] ? `<img id="big" src="${esc(safeUrl(imgs[0]))}" alt="">` : `<div class="gfallback" style="${grad(g.id)}">${esc(g.category)}</div>`}</div>
    ${imgs.length > 1 ? `<div class="thumbs">${imgs.map(u => `<img data-src="${esc(safeUrl(u))}" src="${esc(safeUrl(u))}" alt="">`).join('')}</div>` : ''}`;

  if (!view(`<a class="back" href="#/">← Services</a>
  <div class="cols"><div>
    <div class="card">${media}
      <p class="muted" style="margin-top:14px">${esc(g.category)}</p>
      <h1 class="h1 sm">${esc(g.title)}</h1>
      <p>${revs.length ? `<span class="rate">★ ${avg.toFixed(1)}</span> <span class="muted">(${revs.length} reviews)</span>` : '<span class="muted">Abhi koi review nahi</span>'} ${badge(g.status, GSTATUS)}</p>
      <p class="desc">${esc(g.description || '')}</p>
      ${files.length ? `<h3>Files</h3>${files.map(f => `<span class="filechip">📎 <a href="${esc(safeUrl(f.url))}" target="_blank" rel="noopener noreferrer">${esc(f.name)}</a></span>`).join('')}` : ''}
    </div>
    <div class="card"><h3>Reviews</h3>${revs.map(r => `<div class="rev"><b>${esc(r.users?.full_name || 'Client')}</b> <span class="rate">${stars(r.rating)}</span><div class="muted">${fdate(r.created_at)}</div><p>${esc(r.comment || '')}</p></div>`).join('') || '<p class="muted">Review sirf mukammal orders ke baad aate hain.</p>'}</div>
  </div>
  <aside>
    <div class="card"><h3>Freelancer</h3>
      <a class="sellerlink" href="#/store/${esc(g.owner_id)}">${avatar(g.users?.avatar_url, g.users?.full_name)}<div><b>${esc(g.users?.full_name || '')}</b> <span class="lvl">${esc(level(stats))}</span><div class="muted">${esc(g.users?.title || '')}</div></div></a>
      <p class="muted">${stats?.completed_orders || 0} orders mukammal</p></div>
    <div class="card">
      <div class="tabs" id="tabs">${pk.map((p, i) => `<button class="tab" data-i="${i}">${esc(p.name || C.PKG[i])}</button>`).join('')}</div>
      <div id="pb"></div>
      ${isOwner ? '<p class="muted">Ye aap ki apni service hai.</p>'
        : canOrder ? `<form id="ordF"><label>Requirements</label><textarea name="req" rows="4" required minlength="5" placeholder="Brand, colors, details..."></textarea><button class="btn" style="width:100%">Order karein aur wallet se pay karein</button></form><p class="muted center">Paisa aap ke wallet se turant escrow mein hold ho jayega. Freelancer accept na kare to 48 ghante mein khud refund ho jayega.</p>`
        : !me ? '<a class="btn" style="width:100%;margin-top:8px" href="#/login">Order ke liye log in karein</a>'
        : '<p class="muted">Sirf client account se order ho sakta hai.</p>'}
    </div></aside></div>`, my)) return;

  let sel = pk.length > 1 ? 1 : 0;
  const show = i => {
    sel = i;
    $$('#tabs .tab').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
    const p = pk[i]; if (!p) return;
    $('#pb').innerHTML = `<div class="price"><span>${money(p.price_pkr)}</span><small>+ ${money(fee(p.price_pkr))} service fee</small></div>
      <ul class="feat"><li>⏱ ${p.delivery_days} din delivery</li><li>🔁 Revisions: ${p.revisions_limit == null ? 'Unlimited' : p.revisions_limit}</li>${(p.deliverables || []).map(d => `<li>✔ ${esc(d)}</li>`).join('')}</ul>`;
  };
  $$('#tabs .tab').forEach(b => b.onclick = () => show(+b.dataset.i));
  $$('.thumbs img').forEach(im => im.onclick = () => { const big = $('#big'); if (big) big.src = im.dataset.src; });
  show(sel);
  onSubmit('#ordF', async fd => {
    const oid = await rpc('create_order', { p_gig_id: id, p_pkg: sel, p_requirements: fd.get('req').trim() });
    toast('Order ban gaya, payment escrow mein hold ho gayi. Freelancer ke accept ka intezar karein.');
    go('order/' + oid);
  });
}

async function storePage(uid, my) {
  const [u, st, gg, rv] = await Promise.all([
    sb.from('users').select('id,full_name,role,title,bio,skills,languages,country,avatar_url,cover_url,portfolio').eq('id', uid).maybeSingle(),
    sb.from('seller_stats').select('*').eq('freelancer_id', uid).maybeSingle(),
    sb.from('gigs').select('id,title,category,price_pkr,images,packages').eq('owner_id', uid).eq('status', 'active').order('created_at', { ascending: false }),
    sb.from('reviews').select('rating,comment,created_at,gigs(title),users!reviews_client_id_fkey(full_name)').eq('freelancer_id', uid).order('created_at', { ascending: false }).limit(20)
  ]);
  if (u.error) throw u.error;
  const s = u.data;
  if (!s || s.role !== 'freelancer') return view('<div class="card">Ye profile maujood nahi.</div>', my);
  const port = Array.isArray(s.portfolio) ? s.portfolio : [];
  const stats = st.data, gigs = gg.data || [], revs = rv.data || [];
  const cover = safeUrl(s.cover_url);
  if (!view(`<div class="cover-hero" style="${cover ? `background-image:url('${esc(cover)}')` : grad(uid)}"></div>
    <div class="card profile-head"><div class="row start">${avatar(s.avatar_url, s.full_name, 'xl')}
      <div class="grow1"><h1 class="h1 sm">${esc(s.full_name)} <span class="lvl">${esc(level(stats))}</span></h1>
      <div class="muted">${esc(s.title || 'Freelancer')} · ${esc(s.country || 'Pakistan')}</div></div>
      ${me?.id === uid ? '<a class="btn ghost" href="#/profile">Profile edit karein</a>' : ''}</div>
      <p class="desc">${esc(s.bio || '')}</p>
      <div>${(s.skills || []).map(x => `<span class="skill">${esc(x)}</span>`).join('')}</div>
      <p class="muted">Languages: ${esc((s.languages || []).join(', ') || '—')} · ${stats?.completed_orders || 0} orders mukammal · ${stats?.review_count ? `★ ${Number(stats.avg_rating).toFixed(1)} (${stats.review_count})` : 'abhi koi review nahi'}</p>
    </div>
    ${port.length ? `<h2 class="sec">Portfolio</h2><div class="port">${port.map(p => `<a class="pcard" href="${esc(safeUrl(p.link) || '#')}" target="_blank" rel="noopener noreferrer"><img src="${esc(safeUrl(p.image))}" alt="" loading="lazy"><b>${esc(p.title || '')}</b></a>`).join('')}</div>` : ''}
    <h2 class="sec">Services</h2>
    <div class="grid">${gigs.map(g => gigCard({ ...g, users: { full_name: s.full_name, avatar_url: s.avatar_url }, rc: 0, rating: 0, level: level(stats) })).join('') || '<div class="card muted">Abhi koi active service nahi.</div>'}</div>
    <h2 class="sec">Reviews</h2>
    ${revs.map(r => `<div class="card rev"><b>${esc(r.users?.full_name || 'Client')}</b> <span class="rate">${stars(r.rating)}</span><div class="muted">${esc(r.gigs?.title || '')} · ${fdate(r.created_at)}</div><p>${esc(r.comment || '')}</p></div>`).join('') || '<div class="card muted">Review sirf mukammal orders par aate hain.</div>'}`, my)) return;
}
