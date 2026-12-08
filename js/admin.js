'use strict';
async function adminPage(tab, my) {
  if (me.role !== 'admin') return view('<div class="card">Ye page sirf admin ke liye hai.</div>', my);
  const tabs = { profiles: 'Profiles', gigs: 'Services', payments: 'Payments', withdrawals: 'Withdrawals', disputes: 'Disputes' };
  const A = (fn, args, label, cls, ok, conf) => `<button class="${cls}" data-rpc="${fn}" data-args='${esc(JSON.stringify(args))}' data-ok="${esc(ok)}"${conf ? ` data-confirm="${esc(conf)}"` : ''}>${label}</button>`;
  let body = '', after = null;

  if (tab === 'profiles') {
    const rows = await rpc('admin_pending_profiles', {});
    body = (rows || []).map(r => {
      const p = r.pending_profile || {};
      return `<div class="card">
        <div class="row start">${avatar(p.avatar_url, r.full_name)}<div class="grow1"><b>${esc(r.full_name)}</b><div class="muted">${esc(p.title || '')} · ${esc(p.country || '')}</div></div></div>
        <p class="pre">${esc(p.bio || '')}</p>
        <div>${(p.skills || []).map(s => `<span class="skill">${esc(s)}</span>`).join('')}</div>
        <div class="port" style="margin:12px 0">${(p.portfolio || []).map(x => `<div class="pcard"><img src="${esc(safeUrl(x.image))}" alt=""><b>${esc(x.title || '')}</b>${link(x.link, 'Link')}</div>`).join('') || '<p class="muted">Portfolio khaali hai</p>'}</div>
        <div class="row">${A('admin_review_profile', { p_user: r.id, p_decision: 'approved', p_note: null }, 'Approve', 'btn sm', 'Profile approve ho gayi')}
          <button class="danger sm" data-reject="${esc(r.id)}">Reject</button></div>
      </div>`;
    }).join('') || '<div class="card muted">Koi profile review ke liye nahi.</div>';
    after = () => $$('[data-reject]').forEach(b => b.onclick = () => run(b, async () => {
      const note = prompt('Reject ki wajah likhein (freelancer ko dikhegi)');
      if (!note) return;
      await rpc('admin_review_profile', { p_user: b.dataset.reject, p_decision: 'rejected', p_note: note });
      toast('Profile reject ho gayi'); route();
    }));
  }

  if (tab === 'gigs') {
    const { data, error } = await sb.from('gigs').select('id,title,category,price_pkr,images,files,created_at,users!gigs_owner_id_fkey(full_name)').eq('status', 'pending').order('created_at');
    if (error) throw error;
    body = data.map(g => `<div class="card">
      <div class="row start">${g.images?.[0] ? `<img class="thumb-sm" src="${esc(safeUrl(g.images[0]))}" alt="">` : ''}
        <div class="grow1"><a href="#/gig/${esc(g.id)}"><b>${esc(g.title)}</b></a><div class="muted">${esc(g.category)} · ${esc(g.users?.full_name || '')} · From ${money(g.price_pkr)}</div></div></div>
      <div>${(g.files || []).map(f => `<a class="filechip" href="${esc(safeUrl(f.url))}" target="_blank" rel="noopener noreferrer">📎 ${esc(f.name)}</a>`).join('')}</div>
      <div class="row" style="margin-top:10px">
        ${A('admin_set_gig_status', { p_gig_id: g.id, p_status: 'active' }, 'Approve', 'btn sm', 'Service live ho gayi')}
        ${A('admin_set_gig_status', { p_gig_id: g.id, p_status: 'rejected' }, 'Reject', 'danger sm', 'Service reject ho gayi', 'Service reject karein?')}
      </div></div>`).join('') || '<div class="card muted">Koi service pending nahi.</div>';
  }

  if (tab === 'payments') {
    const { data, error } = await sb.from('orders').select('id,price_pkr,client_fee_pkr,pay_method,txn_id,proof_url,gigs(title)').eq('status', 'payment_review').order('created_at');
    if (error) throw error;
    body = data.map(o => `<div class="card row">
      <div class="grow1"><b>${esc(o.gigs?.title || '')}</b>
        <div class="muted">Client ne dena hai: ${money(o.price_pkr + o.client_fee_pkr)} · ${esc(o.pay_method || 'method nahi')} · Txn: ${esc(o.txn_id || 'nahi')}</div>${link(o.proof_url, 'Screenshot dekhein')}</div>
      <div>${o.txn_id ? A('admin_verify_payment', { p_order_id: o.id }, 'Verify', 'btn sm', 'Payment verify ho gayi', 'Payment verify karein?') : ''}
        ${A('admin_reject_payment', { p_order_id: o.id }, 'Reject', 'danger sm', 'Payment reject ho gayi', 'Payment reject karein?')}</div></div>`).join('')
      || '<div class="card muted">Koi payment pending nahi.</div>';
  }

  if (tab === 'withdrawals') {
    const { data, error } = await sb.from('transactions').select('id,amount_pkr,method,account,created_at,users!transactions_user_id_fkey(full_name)').eq('type', 'withdrawal').eq('status', 'pending').order('created_at');
    if (error) throw error;
    body = data.map(t => `<div class="card row">
      <div class="grow1"><b>${esc(t.users?.full_name || 'User')}</b> · ${money(t.amount_pkr)}
        <div class="muted">${esc(t.method || '')} · <code>${esc(t.account || '')}</code> · ${fdate(t.created_at)}</div></div>
      <div>${A('admin_process_withdrawal', { p_tx_id: t.id, p_decision: 'paid' }, 'Paid', 'btn sm', 'Paid mark ho gaya', 'Payout bhej diya? Confirm karein')}
        ${A('admin_process_withdrawal', { p_tx_id: t.id, p_decision: 'rejected' }, 'Reject', 'danger sm', 'Withdrawal reject ho gayi', 'Balance wapas wallet mein jayega. Pakka?')}</div></div>`).join('')
      || '<div class="card muted">Koi withdrawal pending nahi.</div>';
  }

  if (tab === 'disputes') {
    const { data, error } = await sb.from('disputes').select('id,reason,created_at,order_id,orders(price_pkr,gigs(title))').eq('status', 'open').order('created_at');
    if (error) throw error;
    body = data.map(d => `<div class="card"><b>${esc(d.orders?.gigs?.title || 'Order')}</b> · ${money(d.orders?.price_pkr)}
      <p class="pre">${esc(d.reason)}</p><div class="muted">${fdate(d.created_at)}</div>
      <p><a href="#/order/${esc(d.order_id)}">Chat aur deliverable dekhein</a></p>
      ${A('admin_resolve_dispute', { p_dispute_id: d.id, p_outcome: 'resolved_refund' }, 'Client ko refund', 'dark sm', 'Refund decision save ho gaya', 'Client ko poori rakam refund karein?')}
      ${A('admin_resolve_dispute', { p_dispute_id: d.id, p_outcome: 'resolved_release' }, 'Freelancer ko release', 'btn sm', 'Freelancer ko release ho gaya', 'Freelancer ko release karein (fee ke baad)?')}
    </div>`).join('') || '<div class="card muted">Koi open dispute nahi.</div>';
  }

  if (!view(`<h1 class="h1">Admin</h1>
    <div class="chips">${Object.entries(tabs).map(([k, v]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/admin/${k}">${v}</a>`).join('')}</div>
    ${body}`, my)) return;
  if (after) after();
}
