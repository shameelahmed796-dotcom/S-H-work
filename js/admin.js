'use strict';
async function adminPage(tab, my) {
  if (me.role !== 'admin') return view('<div class="card">Ye page sirf admin ke liye hai.</div>', my);
  const tabs = { profiles: 'Profiles', gigs: 'Services', deposits: 'Deposits', payments: 'Order payments', withdrawals: 'Withdrawals', accounts: 'Bank/Wallet list', disputes: 'Disputes' };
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
        ${A('admin_review_payment', { p_order: o.id, p_ok: false }, 'Reject', 'danger sm', 'Payment reject ho gayi', 'Payment reject karein?')}</div></div>`).join('')
      || '<div class="card muted">Koi payment pending nahi.</div>';
  }

  if (tab === 'deposits') {
    const { data, error } = await sb.from('deposit_requests')
      .select('id,amount_pkr,txn_id,sender_bank,sender_iban,proof_path,created_at,users!deposit_requests_user_id_fkey(full_name),payment_accounts(name)')
      .eq('status', 'pending').order('created_at');
    if (error) throw error;
    body = data.map(d => `<div class="card row">
      <div class="grow1"><b>${esc(d.users?.full_name || 'User')}</b> · ${money(d.amount_pkr)} · ${esc(d.payment_accounts?.name || '')}
        <div class="muted">Bhejne wala: ${esc(d.sender_bank || '')} · IBAN ${esc(d.sender_iban || '')} · Txn ${esc(d.txn_id || '')} · ${fdate(d.created_at)}</div>
        <button type="button" class="ghost sm" data-receipt="${esc(d.proof_path)}">Receipt dekhein</button></div>
      <div>${A('admin_review_deposit', { p_request_id: d.id, p_decision: 'approved', p_note: null }, 'Approve', 'btn sm', 'Deposit approve ho gayi, wallet credit ho gaya', 'Paise bank statement mein aa gaye? Confirm karein')}
        <button class="danger sm" data-reject-dep="${esc(d.id)}">Reject</button></div></div>`).join('')
      || '<div class="card muted">Koi deposit request pending nahi.</div>';
    after = () => {
      $$('[data-receipt]').forEach(b => b.onclick = () => run(b, async () => {
        const { data: s, error: e2 } = await sb.storage.from('receipts').createSignedUrl(b.dataset.receipt, 120);
        if (e2) throw e2;
        window.open(s.signedUrl, '_blank', 'noopener');
      }));
      $$('[data-reject-dep]').forEach(b => b.onclick = () => run(b, async () => {
        const note = prompt('Reject ki wajah likhein (zaroori hai)');
        if (!note) return;
        await rpc('admin_review_deposit', { p_request_id: b.dataset.rejectDep, p_decision: 'rejected', p_note: note });
        toast('Deposit reject ho gayi'); route();
      }));
    };
  }

  if (tab === 'accounts') {
    const { data, error } = await sb.from('payment_accounts').select('*').order('sort_order');
    if (error) throw error;
    body = `<form id="accAdd" class="card">
      <h3>Naya bank / wallet add karein</h3>
      <div class="two">
        <div><label>Naam</label><input name="name" required maxlength="60" placeholder="HBL"></div>
        <div><label>Type</label><select name="kind"><option value="bank">Bank</option><option value="wallet">Wallet</option></select></div>
      </div>
      <div class="two">
        <div><label>Account title</label><input name="account_title" maxlength="80"></div>
        <div><label>Account number</label><input name="account_number" maxlength="34"></div>
      </div>
      <div class="two">
        <div><label>IBAN (bank ke liye)</label><input name="iban" maxlength="34"></div>
        <div><label>Instructions (optional)</label><input name="instructions" maxlength="200"></div>
      </div>
      <button class="btn" style="margin-top:8px">Add karein</button>
    </form>` + (data || []).map(a => `<div class="card row">
      <div class="grow1"><b>${esc(a.name)}</b> (${a.kind}) ${a.is_active ? '' : '<span class="muted">(inactive)</span>'}
        <div class="muted">${esc(a.account_title || '')} ${esc(a.account_number || '')} ${a.iban ? '· IBAN ' + esc(a.iban) : ''}</div></div>
      <div>${A('admin_save_payment_account', { p_id: a.id, p_name: a.name, p_kind: a.kind, p_account_title: a.account_title, p_account_number: a.account_number, p_iban: a.iban, p_instructions: a.instructions, p_is_active: !a.is_active, p_sort_order: a.sort_order || 100 }, a.is_active ? 'Deactivate' : 'Activate', 'ghost sm', 'Update ho gaya')}
        <button class="danger sm" data-del-acc="${esc(a.id)}">Delete</button></div></div>`).join('');
    after = () => {
      onSubmit('#accAdd', async fd => {
        await rpc('admin_save_payment_account', {
          p_id: null, p_name: fd.get('name').trim(), p_kind: fd.get('kind'),
          p_account_title: fd.get('account_title').trim(), p_account_number: fd.get('account_number').trim(),
          p_iban: fd.get('iban').trim(), p_instructions: fd.get('instructions').trim(), p_is_active: true, p_sort_order: 100
        });
        toast('Bank/wallet add ho gaya'); route();
      });
      $$('[data-del-acc]').forEach(b => b.onclick = () => run(b, async () => {
        if (!confirm('Ye bank/wallet hatayein?')) return;
        await rpc('admin_delete_payment_account', { p_id: b.dataset.delAcc });
        toast('Hat gaya'); route();
      }));
    };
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
