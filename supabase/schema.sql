-- SH Works marketplace schema for Supabase (fresh project).
-- Run top-to-bottom in the Supabase SQL Editor as the project database owner.
-- OAuth providers and redirect URLs are configured in Supabase Auth Dashboard, not SQL.
-- External payment/refund payouts cannot be executed by PostgreSQL: admins must confirm
-- the real-world payment/refund in the dashboard/payment provider before calling the
-- corresponding confirmation function. Schedule public.process_order_deadlines() daily
-- using Supabase Cron (pg_cron) or an authenticated Edge Function. It performs internal
-- escrow auto-release after 3 weekdays and marks overdue revision work refund-pending.
-- Business-day calculations exclude Saturday/Sunday; public holidays are not modeled.

begin;

create extension if not exists pgcrypto;

-- All monetary values are PKR. Numeric(12,2) avoids floating-point money arithmetic.
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'client' check (role in ('client','freelancer','admin')),
  full_name text not null default '',
  avatar_url text,
  bio text not null default '',
  skills text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.users(id) on delete cascade,
  balance_pkr numeric(12,2) not null default 0 check (balance_pkr >= 0),
  updated_at timestamptz not null default now()
);

create table public.gigs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 120),
  category text not null check (category in ('Web Development','Graphics & Design','Video Editing','Writing & Translation')),
  description text not null default '',
  price_pkr numeric(12,2) not null check (price_pkr >= 300),
  packages jsonb not null,
  images text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','active','paused','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gigs(id) on delete restrict,
  client_id uuid not null references public.users(id) on delete restrict,
  freelancer_id uuid not null references public.users(id) on delete restrict,
  package_index smallint not null check (package_index between 0 and 2),
  price_pkr numeric(12,2) not null check (price_pkr > 0),
  client_fee_pkr numeric(12,2) not null check (client_fee_pkr >= 0),
  freelancer_fee_pkr numeric(12,2) not null check (freelancer_fee_pkr >= 0),
  delivery_days integer not null check (delivery_days > 0),
  revisions_limit integer check (revisions_limit is null or revisions_limit >= 0),
  revisions_used integer not null default 0 check (revisions_used >= 0),
  requirements text not null check (length(btrim(requirements)) > 0),
  status text not null default 'payment_review' check (status in ('payment_review','in_progress','delivered','revision','disputed','refund_pending','completed','refunded','rejected','cancelled')),
  pay_method text,
  txn_id text,
  proof_url text,
  payment_submitted_at timestamptz,
  payment_verified_at timestamptz,
  delivered_at timestamptz,
  client_decision_due_at timestamptz,
  revision_due_at timestamptz,
  dispute_due_at timestamptz,
  refund_due_at timestamptz,
  deliverable_url text,
  last_revision_response text,
  payout_released_at timestamptz,
  refund_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (client_id <> freelancer_id),
  check (revisions_limit is null or revisions_used <= revisions_limit)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  type text not null check (type in ('withdrawal','earning','refund','adjustment')),
  amount_pkr numeric(12,2) not null check (amount_pkr > 0),
  status text not null default 'pending' check (status in ('pending','paid','rejected','completed')),
  method text,
  account text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'withdrawal' or amount_pkr >= 2000)
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  opened_by uuid not null references public.users(id) on delete restrict,
  reason text not null check (length(btrim(reason)) between 10 and 4000),
  freelancer_response text,
  status text not null default 'open' check (status in ('open','revision','resolved_refund','resolved_release')),
  outcome_note text,
  resolved_by uuid references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete restrict,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  -- Best effort only: this blocks common emails and long digit runs, not every obfuscation.
  constraint messages_no_contact_details check (
    body !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    and body !~ '(\+?[0-9][0-9 ()-]{7,}[0-9])'
  )
);

create table public.order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  uploader_id uuid not null references public.users(id) on delete restrict,
  storage_path text not null check (length(btrim(storage_path)) > 0),
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  reviewer_id uuid not null references public.users(id) on delete restrict,
  reviewee_id uuid not null references public.users(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 1000),
  created_at timestamptz not null default now()
);

-- Foreign-key and common lookup indexes.
create index gigs_owner_id_idx on public.gigs(owner_id);
create index gigs_status_idx on public.gigs(status);
create index orders_client_id_idx on public.orders(client_id);
create index orders_freelancer_id_idx on public.orders(freelancer_id);
create index orders_gig_id_idx on public.orders(gig_id);
create index orders_status_decision_idx on public.orders(status, client_decision_due_at);
create index orders_revision_due_idx on public.orders(status, revision_due_at);
create index messages_order_created_idx on public.messages(order_id, created_at);
create index transactions_user_id_idx on public.transactions(user_id);
create index disputes_order_id_idx on public.disputes(order_id);
create index order_files_order_id_idx on public.order_files(order_id);
create index reviews_reviewee_id_idx on public.reviews(reviewee_id);

-- Small, immutable business-day helper; holidays are intentionally not included.
create or replace function public.add_business_days(p_start timestamptz, p_days integer)
returns timestamptz language plpgsql immutable set search_path = public, pg_temp as $$
declare d date := (p_start at time zone 'UTC')::date; n integer := 0;
begin
  if p_days < 0 then raise exception 'Business days cannot be negative'; end if;
  while n < p_days loop
    d := d + 1;
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return (d + ((p_start at time zone 'UTC')::time)) at time zone 'UTC';
end $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.users u where u.id = (select auth.uid()) and u.role = 'admin')
$$;

create or replace function public.is_order_party(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.orders o where o.id = p_order_id and (o.client_id = (select auth.uid()) or o.freelancer_id = (select auth.uid())))
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.validate_gig_packages()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare p jsonb; i integer; tier text; expected_limit integer;
begin
  if jsonb_typeof(new.packages) <> 'array' or jsonb_array_length(new.packages) <> 3 then
    raise exception 'packages must be an array containing exactly Basic, Standard, Premium';
  end if;
  for i in 0..2 loop
    p := new.packages -> i;
    tier := (array['Basic','Standard','Premium'])[i+1];
    expected_limit := case i when 0 then 1 when 1 then 2 else null end;
    if jsonb_typeof(p) <> 'object'
       or p->>'name' is distinct from tier
       or coalesce((p->>'price_pkr')::numeric,0) < 300
       or coalesce((p->>'delivery_days')::integer,0) < 1
       or jsonb_typeof(p->'deliverables') <> 'array'
       or (i < 2 and (p->>'revisions_limit')::integer is distinct from expected_limit)
       or (i = 2 and p->'revisions_limit' is not null and jsonb_typeof(p->'revisions_limit') <> 'null') then
      raise exception 'Invalid package %: check name, price_pkr, delivery_days, revisions_limit and deliverables', tier;
    end if;
  end loop;
  if new.price_pkr is distinct from (new.packages->0->>'price_pkr')::numeric then
    raise exception 'price_pkr must equal the Basic package price';
  end if;
  return new;
end $$;

-- Profile role is set at signup only; only SQL/database admins can promote an account.
create or replace function public.guard_user_profile()
returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.role not in ('client','freelancer') then raise exception 'Signup role must be client or freelancer'; end if;
    return new;
  end if;
  if (new.id is distinct from old.id or new.email is distinct from old.email or new.role is distinct from old.role)
     and (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Users cannot change id, email or role';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.on_auth_user_created()
returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role','client');
  if requested_role not in ('client','freelancer') then raise exception 'Signup role must be client or freelancer'; end if;
  insert into public.users(id,email,role,full_name,avatar_url)
  values (new.id, new.email, requested_role,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''),'@',1)),
          coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'));
  insert into public.wallets(user_id,balance_pkr) values (new.id,0);
  return new;
end $$;

create trigger users_guard_profile before insert or update on public.users for each row execute function public.guard_user_profile();
create trigger auth_user_created after insert on auth.users for each row execute function public.on_auth_user_created();
create trigger users_updated_at before update on public.users for each row execute function public.touch_updated_at();
create trigger gigs_updated_at before update on public.gigs for each row execute function public.touch_updated_at();
create trigger orders_updated_at before update on public.orders for each row execute function public.touch_updated_at();
create trigger transactions_updated_at before update on public.transactions for each row execute function public.touch_updated_at();
create trigger disputes_updated_at before update on public.disputes for each row execute function public.touch_updated_at();
create trigger gigs_validate_packages before insert or update of packages, price_pkr on public.gigs for each row execute function public.validate_gig_packages();

create or replace function public.guard_gig_write()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      if new.owner_id <> (select auth.uid()) or not exists(select 1 from public.users u where u.id=new.owner_id and u.role='freelancer') or new.status <> 'pending' then
        raise exception 'Freelancers can only create their own pending gigs';
      end if;
    end if;
  elsif (select auth.uid()) is not null and not public.is_admin() then
    if new.owner_id is distinct from old.owner_id then raise exception 'Gig owner cannot be changed'; end if;
    if new.status is distinct from old.status then
      if old.status = 'active' or new.status not in ('paused','pending') then
        raise exception 'Freelancers cannot activate/reject gigs or change an active gig status';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger gigs_guard_write before insert or update on public.gigs for each row execute function public.guard_gig_write();

-- RLS is enabled on every application table.
alter table public.users enable row level security;
alter table public.wallets enable row level security;
alter table public.gigs enable row level security;
alter table public.orders enable row level security;
alter table public.transactions enable row level security;
alter table public.disputes enable row level security;
alter table public.messages enable row level security;
alter table public.order_files enable row level security;
alter table public.reviews enable row level security;

-- Column grants keep private emails and financial details out of public reads.
revoke all on public.users, public.wallets, public.gigs, public.orders, public.transactions, public.disputes, public.messages, public.order_files, public.reviews from public, anon, authenticated;
grant select (id,full_name,role,avatar_url,bio,skills,created_at,updated_at) on public.users to authenticated;
grant update (full_name,avatar_url,bio,skills) on public.users to authenticated;
grant select on public.gigs to anon, authenticated;
grant insert (owner_id,title,category,description,price_pkr,packages,images,status) on public.gigs to authenticated;
grant update (title,category,description,price_pkr,packages,images,status) on public.gigs to authenticated;
grant select on public.orders to authenticated;
grant select on public.wallets to authenticated;
grant select on public.transactions to authenticated;
grant select on public.disputes to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert on public.order_files to authenticated;
grant select on public.reviews to anon, authenticated;

create policy users_select_self on public.users for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy users_update_self on public.users for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy wallets_read_self_admin on public.wallets for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy gigs_public_read on public.gigs for select to anon, authenticated using (status = 'active' or owner_id = (select auth.uid()) or public.is_admin());
create policy gigs_freelancer_insert on public.gigs for insert to authenticated with check (owner_id = (select auth.uid()) and exists(select 1 from public.users u where u.id=(select auth.uid()) and u.role='freelancer') and status='pending');
create policy gigs_owner_admin_update on public.gigs for update to authenticated using (owner_id = (select auth.uid()) or public.is_admin()) with check (owner_id = (select auth.uid()) or public.is_admin());
create policy orders_parties_admin_read on public.orders for select to authenticated using (client_id=(select auth.uid()) or freelancer_id=(select auth.uid()) or public.is_admin());
create policy transactions_read_self_admin on public.transactions for select to authenticated using (user_id=(select auth.uid()) or public.is_admin());
create policy disputes_read_parties_admin on public.disputes for select to authenticated using (public.is_admin() or exists(select 1 from public.orders o where o.id=disputes.order_id and (o.client_id=(select auth.uid()) or o.freelancer_id=(select auth.uid()))));
create policy messages_read_parties_admin on public.messages for select to authenticated using (public.is_admin() or public.is_order_party(order_id));
create policy messages_insert_parties on public.messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and public.is_order_party(order_id)
  and exists(select 1 from public.orders o where o.id=messages.order_id and o.status not in ('completed','refunded'))
);
create policy order_files_read_parties_admin on public.order_files for select to authenticated using (public.is_admin() or public.is_order_party(order_id));
create policy order_files_insert_parties on public.order_files for insert to authenticated with check (
  uploader_id=(select auth.uid()) and public.is_order_party(order_id)
  and exists(select 1 from public.orders o where o.id=order_files.order_id and o.status not in ('completed','refunded'))
);
create policy reviews_public_read on public.reviews for select to anon, authenticated using (true);

-- Public profile view contains only approved public fields; users.email is never exposed.
create or replace view public.public_profiles with (security_barrier=true) as
select id, full_name, role, avatar_url, bio, skills, created_at from public.users where role <> 'admin';
grant select on public.public_profiles to anon, authenticated;

-- Seller levels are derived, never manually stored. Thresholds are explicit product defaults.
create or replace view public.seller_levels with (security_barrier=true) as
select u.id as freelancer_id, u.full_name, count(distinct o.id) filter (where o.status='completed')::integer as completed_orders,
       round(avg(r.rating)::numeric,2) as average_rating,
       case when count(distinct o.id) filter (where o.status='completed') >= 50 and coalesce(avg(r.rating),0) >= 4.8 then 'Top Rated'
            when count(distinct o.id) filter (where o.status='completed') >= 10 and coalesce(avg(r.rating),0) >= 4.5 then 'Level 2'
            else 'Rising Talent' end as seller_level
from public.users u left join public.orders o on o.freelancer_id=u.id and o.status='completed'
left join public.reviews r on r.reviewee_id=u.id
where u.role='freelancer' group by u.id,u.full_name;
grant select on public.seller_levels to anon, authenticated;

-- Order creation derives all prices, fees and delivery/revision terms from the approved gig.
create or replace function public.create_order(p_gig_id uuid,p_pkg integer,p_requirements text)
returns uuid language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare g public.gigs%rowtype; pkg jsonb; oid uuid; price numeric(12,2); lim integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if not exists(select 1 from public.users where id=(select auth.uid()) and role='client') then raise exception 'Only clients can create orders'; end if;
  if p_pkg not between 0 and 2 then raise exception 'Invalid package index'; end if;
  if length(btrim(coalesce(p_requirements,'')))=0 then raise exception 'Requirements are required'; end if;
  select * into g from public.gigs where id=p_gig_id and status='active';
  if not found then raise exception 'Active gig not found'; end if;
  if g.owner_id=(select auth.uid()) then raise exception 'You cannot order your own gig'; end if;
  pkg := g.packages->p_pkg; price := (pkg->>'price_pkr')::numeric;
  lim := case when jsonb_typeof(pkg->'revisions_limit')='null' then null else (pkg->>'revisions_limit')::integer end;
  insert into public.orders(gig_id,client_id,freelancer_id,package_index,price_pkr,client_fee_pkr,freelancer_fee_pkr,delivery_days,revisions_limit,requirements,status)
  values(g.id,(select auth.uid()),g.owner_id,p_pkg,price,round(price*0.05,2),round(price*0.05,2),(pkg->>'delivery_days')::integer,lim,btrim(p_requirements),'payment_review') returning id into oid;
  return oid;
end $$;

create or replace function public.submit_payment(p_order_id uuid,p_method text,p_txn_id text,p_proof_url text default null)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  update public.orders set pay_method=btrim(p_method),txn_id=btrim(p_txn_id),proof_url=nullif(btrim(p_proof_url),''),payment_submitted_at=now()
   where id=p_order_id and client_id=(select auth.uid()) and status='payment_review' and payment_verified_at is null;
  if not found then raise exception 'Payment details cannot be submitted for this order'; end if;
  if coalesce(btrim(p_method),'')='' or coalesce(btrim(p_txn_id),'')='' then raise exception 'Payment method and transaction ID are required'; end if;
end $$;

create or replace function public.admin_verify_payment(p_order_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  update public.orders set status='in_progress',payment_verified_at=now() where id=p_order_id and status='payment_review' and payment_submitted_at is not null;
  if not found then raise exception 'Payment is not submitted or order is not awaiting verification'; end if;
end $$;

create or replace function public.mark_in_progress(p_order_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  update public.orders set status='in_progress',payment_verified_at=coalesce(payment_verified_at,now()) where id=p_order_id and status='payment_review';
  if not found then raise exception 'Order is not awaiting verification'; end if;
end $$;

create or replace function public.mark_delivered(p_order_id uuid,p_deliverable_url text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  update public.orders set status='delivered',deliverable_url=nullif(btrim(p_deliverable_url),''),delivered_at=now(),client_decision_due_at=public.add_business_days(now(),3),revision_due_at=null
   where id=p_order_id and freelancer_id=(select auth.uid()) and status='in_progress';
  if not found then raise exception 'Only the assigned freelancer can deliver an in-progress order'; end if;
  if coalesce(btrim(p_deliverable_url),'')='' then raise exception 'Deliverable URL is required'; end if;
end $$;

create or replace function public.credit_freelancer_for_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype; payout numeric(12,2);
begin
  select * into o from public.orders where id=p_order_id for update;
  if o.payout_released_at is not null then return; end if;
  payout := o.price_pkr-o.freelancer_fee_pkr;
  update public.wallets set balance_pkr=balance_pkr+payout,updated_at=now() where user_id=o.freelancer_id;
  insert into public.transactions(user_id,order_id,type,amount_pkr,status) values(o.freelancer_id,o.id,'earning',payout,'completed');
  update public.orders set payout_released_at=now() where id=o.id;
end $$;

create or replace function public.accept_delivery(p_order_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id=p_order_id for update;
  if o.client_id is distinct from (select auth.uid()) or o.status not in ('delivered','revision') then raise exception 'Only the client can accept a delivered order'; end if;
  update public.orders set status='completed',client_decision_due_at=null,revision_due_at=null where id=o.id;
  perform public.credit_freelancer_for_order(o.id);
end $$;

create or replace function public.reject_delivery(p_order_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id=p_order_id for update;
  if o.client_id is distinct from (select auth.uid()) or o.status not in ('delivered','revision') then raise exception 'Only the client can request a revision after delivery'; end if;
  if length(btrim(coalesce(p_reason,''))) < 10 then raise exception 'Describe the problem in at least 10 characters'; end if;
  if o.revisions_limit is not null and o.revisions_used >= o.revisions_limit then raise exception 'Revision limit reached; request a refund or open a dispute'; end if;
  update public.orders set status='revision',requirements=requirements||E'\n\nRevision request: '||btrim(p_reason),revisions_used=revisions_used+1,revision_due_at=public.add_business_days(now(),1),client_decision_due_at=null where id=o.id;
  insert into public.disputes(order_id,opened_by,reason,status) values(o.id,(select auth.uid()),btrim(p_reason),'revision');
end $$;

create or replace function public.respond_to_dispute(p_order_id uuid,p_response text,p_deliverable_url text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  update public.orders set status='delivered',last_revision_response=btrim(p_response),deliverable_url=nullif(btrim(p_deliverable_url),''),delivered_at=now(),client_decision_due_at=public.add_business_days(now(),3),revision_due_at=null
   where id=p_order_id and freelancer_id=(select auth.uid()) and status='revision' and revision_due_at>=now();
  if not found then raise exception 'Revision is not available or its one-day deadline has passed'; end if;
  if coalesce(btrim(p_response),'')='' or coalesce(btrim(p_deliverable_url),'')='' then raise exception 'Response and deliverable URL are required'; end if;
  update public.disputes set freelancer_response=btrim(p_response),status='revision',updated_at=now() where order_id=p_order_id and status='revision';
end $$;

create or replace function public.request_improvement(p_order_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  perform public.reject_delivery(p_order_id,p_reason);
end $$;

create or replace function public.request_refund(p_order_id uuid,p_reason text default null)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id=p_order_id for update;
  if o.client_id is distinct from (select auth.uid()) or o.status not in ('delivered','revision') then raise exception 'Refund can only be requested by the client after delivery'; end if;
  if o.status='revision' and o.revision_due_at>now() then raise exception 'Wait for the one-day revision period or open a dispute'; end if;
  update public.orders set status='refund_pending',refund_due_at=public.add_business_days(now(),5),client_decision_due_at=null,revision_due_at=null where id=o.id;
  if coalesce(btrim(p_reason),'')<>'' then insert into public.disputes(order_id,opened_by,reason,status) values(o.id,(select auth.uid()),left(btrim(p_reason),4000),'open'); end if;
end $$;

create or replace function public.open_dispute(p_order_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype; did uuid;
begin
  select * into o from public.orders where id=p_order_id for update;
  if o.client_id is distinct from (select auth.uid()) or o.status not in ('delivered','revision') then raise exception 'Only the client can dispute an undelivered/uncompleted order'; end if;
  if length(btrim(coalesce(p_reason,''))) < 10 then raise exception 'Explain the dispute in at least 10 characters'; end if;
  update public.orders set status='disputed',dispute_due_at=now(),client_decision_due_at=null,revision_due_at=null where id=o.id;
  insert into public.disputes(order_id,opened_by,reason,status) values(o.id,(select auth.uid()),btrim(p_reason),'open') returning id into did;
  return did;
end $$;

create or replace function public.resolve_dispute(p_dispute_id uuid,p_outcome text,p_note text default null)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare d public.disputes%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  select * into d from public.disputes where id=p_dispute_id for update;
  if not found or d.status not in ('open','revision') then raise exception 'Open dispute not found'; end if;
  if p_outcome not in ('resolved_refund','resolved_release') then raise exception 'Invalid dispute outcome'; end if;
  update public.disputes set status=p_outcome,outcome_note=p_note,resolved_by=(select auth.uid()) where id=d.id;
  if p_outcome='resolved_release' then
    update public.orders set status='completed',dispute_due_at=null where id=d.order_id;
    perform public.credit_freelancer_for_order(d.order_id);
  else
    update public.orders set status='refund_pending',refund_due_at=public.add_business_days(now(),5),dispute_due_at=null where id=d.order_id;
  end if;
end $$;

create or replace function public.admin_complete_refund(p_order_id uuid)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if o.status <> 'refund_pending' then raise exception 'Order is not awaiting refund completion'; end if;
  update public.orders set status='refunded',refund_completed_at=now() where id=o.id;
  insert into public.transactions(user_id,order_id,type,amount_pkr,status) values(o.client_id,o.id,'refund',o.price_pkr+o.client_fee_pkr,'completed');
end $$;

create or replace function public.submit_review(p_order_id uuid,p_rating integer,p_comment text default '')
returns uuid language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare o public.orders%rowtype; rid uuid;
begin
  select * into o from public.orders where id=p_order_id;
  if o.status <> 'completed' or o.client_id is distinct from (select auth.uid()) then raise exception 'Only the client can review a completed order'; end if;
  insert into public.reviews(order_id,reviewer_id,reviewee_id,rating,comment) values(o.id,o.client_id,o.freelancer_id,p_rating,coalesce(p_comment,'')) returning id into rid;
  return rid;
end $$;

create or replace function public.request_withdrawal(p_amount numeric,p_method text,p_account text)
returns uuid language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare tid uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in required'; end if;
  if p_amount < 2000 then raise exception 'Minimum withdrawal is PKR 2000'; end if;
  if p_amount <> round(p_amount,2) or p_method is null or btrim(p_method)='' or p_account is null or btrim(p_account)='' then raise exception 'Valid amount, method and account are required'; end if;
  update public.wallets set balance_pkr=balance_pkr-p_amount,updated_at=now() where user_id=(select auth.uid()) and balance_pkr>=p_amount;
  if not found then raise exception 'Insufficient wallet balance'; end if;
  insert into public.transactions(user_id,type,amount_pkr,status,method,account) values((select auth.uid()),'withdrawal',p_amount,'pending',btrim(p_method),btrim(p_account)) returning id into tid;
  return tid;
end $$;

create or replace function public.admin_process_withdrawal(p_tx_id uuid,p_decision text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare t public.transactions%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if p_decision not in ('paid','rejected') then raise exception 'Decision must be paid or rejected'; end if;
  select * into t from public.transactions where id=p_tx_id and type='withdrawal' for update;
  if not found or t.status<>'pending' then raise exception 'Pending withdrawal not found'; end if;
  update public.transactions set status=p_decision where id=t.id;
  if p_decision='rejected' then update public.wallets set balance_pkr=balance_pkr+t.amount_pkr,updated_at=now() where user_id=t.user_id; end if;
end $$;

create or replace function public.admin_set_gig_status(p_gig_id uuid,p_status text)
returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if p_status not in ('active','rejected','paused','pending') then raise exception 'Invalid gig status'; end if;
  update public.gigs set status=p_status where id=p_gig_id;
  if not found then raise exception 'Gig not found'; end if;
end $$;

create or replace function public.process_order_deadlines()
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; n integer := 0;
begin
  -- Called by a trusted scheduled job, never by an untrusted browser.
  for o in select id,status from public.orders where
    (status='delivered' and client_decision_due_at<=now()) or (status='revision' and revision_due_at<=now())
    for update skip locked loop
    if o.status='delivered' then
      update public.orders set status='completed' where id=o.id;
      perform public.credit_freelancer_for_order(o.id);
    else
      update public.orders set status='refund_pending',refund_due_at=public.add_business_days(now(),5) where id=o.id;
    end if;
    n := n+1;
  end loop;
  return n;
end $$;

-- Function execution is explicitly limited; SECURITY DEFINER functions have fixed search_path.
revoke all on function public.add_business_days(timestamptz,integer) from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_order_party(uuid) from public, anon;
revoke all on function public.credit_freelancer_for_order(uuid) from public, anon, authenticated;
revoke all on function public.on_auth_user_created() from public, anon, authenticated;
revoke all on function public.guard_user_profile() from public, anon, authenticated;
revoke all on function public.guard_gig_write() from public, anon, authenticated;
revoke all on function public.validate_gig_packages() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.create_order(uuid,integer,text) from public, anon;
revoke all on function public.submit_payment(uuid,text,text,text) from public, anon;
revoke all on function public.admin_verify_payment(uuid) from public, anon;
revoke all on function public.mark_in_progress(uuid) from public, anon;
revoke all on function public.mark_delivered(uuid,text) from public, anon;
revoke all on function public.accept_delivery(uuid) from public, anon;
revoke all on function public.reject_delivery(uuid,text) from public, anon;
revoke all on function public.respond_to_dispute(uuid,text,text) from public, anon;
revoke all on function public.request_improvement(uuid,text) from public, anon;
revoke all on function public.request_refund(uuid,text) from public, anon;
revoke all on function public.open_dispute(uuid,text) from public, anon;
revoke all on function public.resolve_dispute(uuid,text,text) from public, anon;
revoke all on function public.admin_complete_refund(uuid) from public, anon;
revoke all on function public.submit_review(uuid,integer,text) from public, anon;
revoke all on function public.request_withdrawal(numeric,text,text) from public, anon;
revoke all on function public.admin_process_withdrawal(uuid,text) from public, anon;
revoke all on function public.admin_set_gig_status(uuid,text) from public, anon;
revoke all on function public.process_order_deadlines() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_order_party(uuid) to authenticated;
grant execute on function public.create_order(uuid,integer,text) to authenticated;
grant execute on function public.submit_payment(uuid,text,text,text) to authenticated;
grant execute on function public.admin_verify_payment(uuid) to authenticated;
grant execute on function public.mark_in_progress(uuid) to authenticated;
grant execute on function public.mark_delivered(uuid,text) to authenticated;
grant execute on function public.accept_delivery(uuid) to authenticated;
grant execute on function public.reject_delivery(uuid,text) to authenticated;
grant execute on function public.respond_to_dispute(uuid,text,text) to authenticated;
grant execute on function public.request_improvement(uuid,text) to authenticated;
grant execute on function public.request_refund(uuid,text) to authenticated;
grant execute on function public.open_dispute(uuid,text) to authenticated;
grant execute on function public.resolve_dispute(uuid,text,text) to authenticated;
grant execute on function public.admin_complete_refund(uuid) to authenticated;
grant execute on function public.submit_review(uuid,integer,text) to authenticated;
grant execute on function public.request_withdrawal(numeric,text,text) to authenticated;
grant execute on function public.admin_process_withdrawal(uuid,text) to authenticated;
grant execute on function public.admin_set_gig_status(uuid,text) to authenticated;
grant execute on function public.process_order_deadlines() to service_role;

-- Add messages and order status changes to Supabase Realtime if the publication exists.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='orders') then
      alter publication supabase_realtime add table public.orders;
    end if;
  end if;
end $$;

commit;

-- OAuth setup (Google/Apple): enable each provider in Authentication > Providers,
-- enter provider-issued credentials, and register this callback with each provider:
-- https://zsmeakenbxtdmpkniiat.supabase.co/auth/v1/callback
-- Add the deployed site URL and redirect to Authentication > URL Configuration:
-- https://shameelahmed796-dotcom.github.io/S-H-work/
-- Do not put provider secrets or service_role keys in the browser or this SQL file.
