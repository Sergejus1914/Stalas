-- STALAS 2 etapas: rezervacijos, partnerių rolės, užimtumas, išankstiniai užsakymai,
-- pranešimų eilė ir veiksmų žurnalas. Paleiskite po 0001_init.sql.
-- Laiko zona visur: Europe/Vilnius.

-- ---------- Stulpeliai ----------
alter table restaurants add column if not exists is_test boolean not null default false; -- bandomieji restoranai niekada nerodomi tarp tikrųjų

alter table restaurant_partners
  add column if not exists status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  add column if not exists reservations_enabled boolean not null default false,
  add column if not exists auto_confirm boolean not null default true,
  add column if not exists min_notice_min int not null default 120 check (min_notice_min >= 0),
  add column if not exists max_advance_days int not null default 60 check (max_advance_days between 1 and 365),
  add column if not exists duration_min int not null default 120 check (duration_min between 30 and 480),
  add column if not exists slot_step_min int not null default 30 check (slot_step_min between 15 and 120),
  add column if not exists cancel_before_min int not null default 120 check (cancel_before_min >= 0),
  add column if not exists preorder_deadline_min int not null default 180 check (preorder_deadline_min >= 0),
  add column if not exists max_party int not null default 12 check (max_party between 1 and 50),
  add column if not exists cancellation_policy text;

alter table reservations add column if not exists hold_expires_at timestamptz;
alter table food_orders add column if not exists total_cents int not null default 0;
create index if not exists reservations_rest_time on reservations using gist (restaurant_id, during);

-- ---------- Naujos lentelės ----------
create table if not exists restaurant_members (restaurant_id uuid references restaurants on delete cascade, user_id uuid references auth.users on delete cascade,
  role text not null default 'staff' check (role in ('owner','staff')), primary key (restaurant_id, user_id));
create table if not exists table_blocks (id uuid primary key default gen_random_uuid(), table_id uuid not null references dining_tables on delete cascade, during tstzrange not null, reason text);
create table if not exists closures (id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references restaurants on delete cascade, during tstzrange not null, reason text);
create table if not exists notifications (id uuid primary key default gen_random_uuid(), kind text, to_email text, subject text, body text, created_at timestamptz default now(), sent_at timestamptz, error text);
create table if not exists audit_log (id bigserial primary key, at timestamptz default now(), actor uuid, action text not null, entity text, entity_id uuid, detail jsonb default '{}');
create table if not exists push_subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, endpoint text unique not null, keys jsonb not null); -- paruošta, siuntimas dar nesukurtas

-- Tikri restoranai ir bandomieji atskirti: viešas vaizdas rodo tik tikruosius.
create or replace view public_restaurants with (security_invoker = true) as
  select id, name, category, cuisine, address, phone, website, opening_hours, st_y(location::geometry) as lat, st_x(location::geometry) as lon, status, source, source_updated_at
  from restaurants where active and not is_test;
create or replace view test_restaurants with (security_invoker = true) as
  select id, name, category, cuisine, address, phone, website, opening_hours, st_y(location::geometry) as lat, st_x(location::geometry) as lon, status, source, source_updated_at
  from restaurants where active and is_test;

-- ---------- Pagalbinės funkcijos ----------
create or replace function is_member(r uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from restaurant_members where restaurant_id = r and user_id = auth.uid()) $$;
create or replace function is_owner(r uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from restaurant_members where restaurant_id = r and user_id = auth.uid() and role = 'owner') $$;
create or replace function can_see_reservation(rid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from reservations r where r.id = rid and (r.customer_id = auth.uid() or is_member(r.restaurant_id) or is_admin())) $$;
create or replace function audit(a text, e text, i uuid, d jsonb default '{}') returns void language sql security definer set search_path = public as $$
  insert into audit_log (actor, action, entity, entity_id, detail) values (auth.uid(), a, e, i, d) $$;
create or replace function notify(k text, to_email text, sub text, body text) returns void language sql security definer set search_path = public as $$
  insert into notifications (kind, to_email, subject, body) select k, to_email, sub, body where to_email is not null $$;
create or replace function notify_members(rid uuid, k text, sub text, body text) returns void language sql security definer set search_path = public as $$
  insert into notifications (kind, to_email, subject, body) select k, u.email, sub, body from restaurant_members m join auth.users u on u.id = m.user_id where m.restaurant_id = rid and u.email is not null $$;
create or replace function vilnius(t timestamptz) returns text language sql stable as $$ select to_char(t at time zone 'Europe/Vilnius', 'YYYY-MM-DD HH24:MI') $$;

create or replace function sync_listing() returns trigger language plpgsql security definer set search_path = public as $$
begin update restaurants set status = (case when new.status = 'approved' and new.reservations_enabled then 'reservations' when new.status = 'approved' then 'partner' else 'listed' end)::listing_status where id = new.restaurant_id; return new; end $$;
drop trigger if exists partner_listing on restaurant_partners;
create trigger partner_listing after insert or update on restaurant_partners for each row execute function sync_listing();

create or replace function expire_holds() returns int language sql security definer set search_path = public as $$
  with u as (update reservations set status = 'cancelled' where hold_expires_at is not null and hold_expires_at < now() and status = 'pending' returning 1) select count(*)::int from u $$;

create or replace function find_table(p_r uuid, p_during tstzrange, p_party int, p_area text default null) returns uuid language sql stable security definer set search_path = public as $$
  select t.id from dining_tables t where t.restaurant_id = p_r and t.seats >= p_party and (p_area is null or t.area = p_area)
    and not exists (select 1 from reservations x where x.table_id = t.id and x.status in ('pending','confirmed') and (x.hold_expires_at is null or x.hold_expires_at > now()) and x.during && p_during)
    and not exists (select 1 from table_blocks b where b.table_id = t.id and b.during && p_during)
  order by t.seats, t.label limit 1 $$;

-- Laisvi laikai: tik pagal restorano nustatytą darbo laiką, staliukus, esamas rezervacijas, blokavimus ir uždarymus.
-- Rodomi tik laikai; kitų klientų duomenys niekada negrąžinami.
create or replace function available_slots(p_r uuid, p_date date, p_party int, p_area text default null) returns table (slot timestamptz) language sql stable security definer set search_path = public as $$
  select s from restaurant_partners p
  join restaurant_hours h on h.restaurant_id = p.restaurant_id and h.weekday = extract(dow from p_date)::int and h.closes > h.opens
  cross join lateral generate_series((p_date + h.opens)::timestamp at time zone 'Europe/Vilnius', ((p_date + h.closes)::timestamp at time zone 'Europe/Vilnius') - make_interval(mins => p.duration_min), make_interval(mins => p.slot_step_min)) s
  where p.restaurant_id = p_r and p.status = 'approved' and p.reservations_enabled and p_party between 1 and p.max_party
    and s >= now() + make_interval(mins => p.min_notice_min)
    and p_date <= (now() at time zone 'Europe/Vilnius')::date + p.max_advance_days
    and not exists (select 1 from closures c where c.restaurant_id = p_r and c.during && tstzrange(s, s + make_interval(mins => p.duration_min)))
    and find_table(p_r, tstzrange(s, s + make_interval(mins => p.duration_min)), p_party, p_area) is not null
  order by s $$;

-- ---------- Klientas: laikinas užrezervavimas (5 min.) ----------
create or replace function hold_reservation(p_r uuid, p_start timestamptz, p_party int, p_area text default null) returns table (reservation_id uuid, expires_at timestamptz) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare pt restaurant_partners; tid uuid; d tstzrange; rid uuid; exp timestamptz := now() + interval '5 minutes';
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtext(p_r::text)); -- vienu metu viename restorane užsakoma po vieną; duomenų bazės apribojimas yra galutinė apsauga
  perform expire_holds();
  select * into pt from restaurant_partners where restaurant_id = p_r and status = 'approved' and reservations_enabled;
  if not found then raise exception 'reservations_disabled'; end if;
  if (select count(*) from reservations where customer_id = auth.uid() and hold_expires_at > now() and status = 'pending') >= 3 then raise exception 'too_many_holds'; end if;
  if not exists (select 1 from available_slots(p_r, (p_start at time zone 'Europe/Vilnius')::date, p_party, p_area) a where a.slot = p_start) then raise exception 'slot_unavailable'; end if;
  d := tstzrange(p_start, p_start + make_interval(mins => pt.duration_min));
  tid := find_table(p_r, d, p_party, p_area);
  if tid is null then raise exception 'slot_unavailable'; end if;
  insert into customers (id) values (auth.uid()) on conflict do nothing;
  insert into reservations (restaurant_id, table_id, customer_id, party_size, during, status, hold_expires_at)
    values (p_r, tid, auth.uid(), p_party, d, 'pending', exp) returning id into rid;
  return query select rid, exp;
exception when exclusion_violation then raise exception 'slot_unavailable';
end $$;

-- ---------- Klientas: patvirtinimas su kontaktais ir (nebūtinu) išankstiniu užsakymu ----------
-- p_items: [{"item_id": "...", "qty": 2, "serve_at": "2027-01-10T19:30:00+02:00"}]
create or replace function confirm_reservation(p_id uuid, p_name text, p_phone text, p_note text default null, p_items jsonb default '[]') returns reservation_status language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r reservations; pt restaurant_partners; oid uuid; it jsonb; item menu_items; st reservation_status; em text; rname text; total int := 0;
begin
  select * into r from reservations where id = p_id and customer_id = auth.uid() for update;
  if not found then raise exception 'not_found'; end if;
  if r.hold_expires_at is null then raise exception 'already_confirmed'; end if;
  if r.hold_expires_at < now() or r.status <> 'pending' then raise exception 'hold_expired'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if regexp_replace(coalesce(p_phone, ''), '\s', '', 'g') !~ '^(\+370|0|8)6[0-9]{7}$' then raise exception 'invalid_phone'; end if;
  select * into pt from restaurant_partners where restaurant_id = r.restaurant_id;
  if pt.status <> 'approved' or not pt.reservations_enabled then raise exception 'reservations_disabled'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) > 0 then
    if not pt.preorder_enabled then raise exception 'preorder_disabled'; end if;
    if lower(r.during) < now() + make_interval(mins => pt.preorder_deadline_min) then raise exception 'preorder_deadline_passed'; end if;
    insert into food_orders (reservation_id) values (p_id) returning id into oid;
    for it in select * from jsonb_array_elements(p_items) loop
      select i.* into item from menu_items i join menus m on m.id = i.menu_id where i.id = (it->>'item_id')::uuid and m.restaurant_id = r.restaurant_id and i.available;
      if not found then raise exception 'item_unavailable'; end if;
      if coalesce((it->>'qty')::int, 0) not between 1 and 50 then raise exception 'invalid_quantity'; end if;
      if (it->>'serve_at')::timestamptz < lower(r.during) or (it->>'serve_at')::timestamptz >= upper(r.during) then raise exception 'invalid_serve_time'; end if;
      insert into order_items (order_id, menu_item_id, qty, serve_at) values (oid, item.id, (it->>'qty')::int, (it->>'serve_at')::timestamptz);
      total := total + item.price_cents * (it->>'qty')::int;
    end loop;
    update food_orders set total_cents = total where id = oid; -- apmokėjimas atskirai: mokėjimo būseną keičia tik mokėjimų tiekėjo patvirtinimas
  end if;
  st := (case when pt.auto_confirm then 'confirmed' else 'pending' end)::reservation_status;
  update reservations set contact_name = trim(p_name), contact_phone = regexp_replace(p_phone, '\s', '', 'g'), note = p_note, hold_expires_at = null, status = st where id = p_id;
  select name into rname from restaurants where id = r.restaurant_id; select email into em from auth.users where id = auth.uid();
  perform audit('reservation.create', 'reservation', p_id, jsonb_build_object('status', st, 'preorder_cents', total));
  perform notify_members(r.restaurant_id, 'reservation_new', 'Nauja rezervacija: ' || vilnius(lower(r.during)),
    format('%s, svečių: %s, %s%s', trim(p_name), r.party_size, case when st = 'pending' then 'laukia patvirtinimo' else 'patvirtinta' end, case when total > 0 then format(', išankstinis užsakymas %s €', to_char(total / 100.0, 'FM999990.00')) else '' end));
  perform notify('reservation_customer', em, rname || ': rezervacija ' || case when st = 'pending' then 'gauta, laukia restorano patvirtinimo' else 'patvirtinta' end, format('%s, %s, svečių: %s', rname, vilnius(lower(r.during)), r.party_size));
  return st;
end $$;

-- ---------- Atšaukimas (klientas arba restoranas) ----------
create or replace function cancel_reservation(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r reservations; pt restaurant_partners; mine boolean;
begin
  select * into r from reservations where id = p_id for update; if not found then raise exception 'not_found'; end if;
  mine := r.customer_id = auth.uid();
  if not (mine or is_member(r.restaurant_id) or is_admin()) then raise exception 'forbidden'; end if;
  if r.status not in ('pending','confirmed') then raise exception 'not_cancellable'; end if;
  select * into pt from restaurant_partners where restaurant_id = r.restaurant_id;
  if mine and r.hold_expires_at is null and lower(r.during) < now() + make_interval(mins => pt.cancel_before_min) then raise exception 'too_late'; end if;
  update reservations set status = 'cancelled' where id = p_id;
  update food_orders set status = 'cancelled' where reservation_id = p_id;
  perform audit('reservation.cancel', 'reservation', p_id, jsonb_build_object('by', case when mine then 'customer' else 'restaurant' end));
  if mine then perform notify_members(r.restaurant_id, 'reservation_cancelled', 'Rezervacija atšaukta: ' || vilnius(lower(r.during)), coalesce(r.contact_name, '') || ' atšaukė rezervaciją');
  else perform notify('reservation_cancelled', (select email from auth.users where id = r.customer_id), 'Jūsų rezervacija atšaukta', vilnius(lower(r.during))); end if;
end $$;

-- ---------- Restoranas: priimti / atmesti (kai įjungtas rankinis patvirtinimas) ----------
create or replace function respond_reservation(p_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public as $$
declare r reservations;
begin
  select * into r from reservations where id = p_id for update; if not found then raise exception 'not_found'; end if;
  if not is_member(r.restaurant_id) then raise exception 'forbidden'; end if;
  if r.status <> 'pending' or r.hold_expires_at is not null then raise exception 'not_pending'; end if;
  update reservations set status = (case when p_accept then 'confirmed' else 'declined' end)::reservation_status where id = p_id;
  if not p_accept then update food_orders set status = 'cancelled' where reservation_id = p_id; end if;
  perform audit('reservation.' || case when p_accept then 'accept' else 'decline' end, 'reservation', p_id);
  perform notify('reservation_customer', (select email from auth.users where id = r.customer_id), case when p_accept then 'Rezervacija patvirtinta' else 'Rezervacija atmesta' end, vilnius(lower(r.during)));
end $$;

-- ---------- Virtuvė: užsakymo būsena ----------
create or replace function set_order_status(p_order uuid, p_status order_status) returns void language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select r.restaurant_id into rid from food_orders o join reservations r on r.id = o.reservation_id where o.id = p_order;
  if rid is null then raise exception 'not_found'; end if;
  if not is_member(rid) then raise exception 'forbidden'; end if;
  update food_orders set status = p_status where id = p_order;
  perform audit('order.status', 'food_order', p_order, jsonb_build_object('status', p_status));
end $$;

-- ---------- Partneriai ----------
create or replace function register_partner(p_r uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from restaurants where id = p_r and active) then raise exception 'not_found'; end if;
  if exists (select 1 from restaurant_partners where restaurant_id = p_r) then raise exception 'already_claimed'; end if;
  insert into restaurant_partners (restaurant_id, owner_id) values (p_r, auth.uid());
  insert into restaurant_members (restaurant_id, user_id, role) values (p_r, auth.uid(), 'owner');
  perform audit('partner.register', 'restaurant', p_r);
end $$;

-- Restoranas, kurio dar nėra žemėlapyje
create or replace function register_new_restaurant(p_name text, p_address text, p_lat float8, p_lon float8, p_category text default 'restaurant') returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if p_lat not between 54.567 and 54.832 or p_lon not between 25.02 and 25.48 then raise exception 'outside_vilnius'; end if;
  insert into restaurants (source, source_id, name, category, address, location, status)
    values ('partner', gen_random_uuid()::text, trim(p_name), p_category, p_address, st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography, 'listed') returning id into rid;
  perform register_partner(rid);
  return rid;
end $$;

create or replace function add_staff(p_r uuid, p_email text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not is_owner(p_r) then raise exception 'forbidden'; end if;
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'user_not_found'; end if;
  insert into restaurant_members (restaurant_id, user_id, role) values (p_r, u, 'staff') on conflict do nothing;
  perform audit('partner.add_staff', 'restaurant', p_r, jsonb_build_object('user', u));
end $$;

create or replace function partner_update_settings(p_r uuid, p jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner(p_r) then raise exception 'forbidden'; end if;
  if (p->>'reservations_enabled')::boolean is true and (select status from restaurant_partners where restaurant_id = p_r) <> 'approved' then raise exception 'not_approved'; end if;
  update restaurant_partners set
    reservations_enabled = coalesce((p->>'reservations_enabled')::boolean, reservations_enabled),
    auto_confirm = coalesce((p->>'auto_confirm')::boolean, auto_confirm),
    preorder_enabled = coalesce((p->>'preorder_enabled')::boolean, preorder_enabled),
    min_notice_min = coalesce((p->>'min_notice_min')::int, min_notice_min),
    max_advance_days = coalesce((p->>'max_advance_days')::int, max_advance_days),
    duration_min = coalesce((p->>'duration_min')::int, duration_min),
    slot_step_min = coalesce((p->>'slot_step_min')::int, slot_step_min),
    cancel_before_min = coalesce((p->>'cancel_before_min')::int, cancel_before_min),
    preorder_deadline_min = coalesce((p->>'preorder_deadline_min')::int, preorder_deadline_min),
    max_party = coalesce((p->>'max_party')::int, max_party),
    cancellation_policy = coalesce(p->>'cancellation_policy', cancellation_policy)
  where restaurant_id = p_r;
  perform audit('partner.settings', 'restaurant', p_r, p);
end $$;

-- ---------- Administratorius ----------
create or replace function admin_set_partner_status(p_r uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update restaurant_partners set status = p_status, approved_at = case when p_status = 'approved' then now() else approved_at end,
    reservations_enabled = case when p_status = 'approved' then reservations_enabled else false end where restaurant_id = p_r;
  if not found then raise exception 'not_found'; end if;
  perform audit('partner.' || p_status, 'restaurant', p_r);
end $$;

-- ---------- Eilučių lygio saugumas (RLS) ----------
do $$ declare t text; begin foreach t in array array['restaurant_members','table_blocks','closures','notifications','audit_log','push_subscriptions'] loop execute format('alter table %I enable row level security', t); end loop; end $$;
drop policy if exists m_self on restaurant_members;  create policy m_self on restaurant_members for select using (user_id = auth.uid() or is_member(restaurant_id) or is_admin());
drop policy if exists rp_member on restaurant_partners; create policy rp_member on restaurant_partners for select using (is_member(restaurant_id) or is_admin());
drop policy if exists res_member on reservations;   create policy res_member on reservations for select using ((is_member(restaurant_id) and hold_expires_at is null) or is_admin());
drop policy if exists tbl_read on dining_tables;    create policy tbl_read on dining_tables for select using (is_member(restaurant_id) or is_admin());
drop policy if exists tbl_member on dining_tables;  create policy tbl_member on dining_tables for insert with check (is_member(restaurant_id));
drop policy if exists tbl_upd on dining_tables;     create policy tbl_upd on dining_tables for update using (is_member(restaurant_id)) with check (is_member(restaurant_id));
drop policy if exists tbl_del on dining_tables;     create policy tbl_del on dining_tables for delete using (is_member(restaurant_id));
drop policy if exists hrs_ins on restaurant_hours;  create policy hrs_ins on restaurant_hours for insert with check (is_member(restaurant_id));
drop policy if exists hrs_upd on restaurant_hours;  create policy hrs_upd on restaurant_hours for update using (is_member(restaurant_id)) with check (is_member(restaurant_id));
drop policy if exists hrs_del on restaurant_hours;  create policy hrs_del on restaurant_hours for delete using (is_member(restaurant_id));
drop policy if exists menu_ins on menus;            create policy menu_ins on menus for insert with check (is_member(restaurant_id));
drop policy if exists menu_upd on menus;            create policy menu_upd on menus for update using (is_member(restaurant_id)) with check (is_member(restaurant_id));
drop policy if exists menu_del on menus;            create policy menu_del on menus for delete using (is_member(restaurant_id));
drop policy if exists item_member_read on menu_items; create policy item_member_read on menu_items for select using (exists (select 1 from menus m where m.id = menu_id and is_member(m.restaurant_id)));
drop policy if exists item_ins on menu_items;       create policy item_ins on menu_items for insert with check (exists (select 1 from menus m where m.id = menu_id and is_member(m.restaurant_id)));
drop policy if exists item_upd on menu_items;       create policy item_upd on menu_items for update using (exists (select 1 from menus m where m.id = menu_id and is_member(m.restaurant_id))) with check (exists (select 1 from menus m where m.id = menu_id and is_member(m.restaurant_id)));
drop policy if exists item_del on menu_items;       create policy item_del on menu_items for delete using (exists (select 1 from menus m where m.id = menu_id and is_member(m.restaurant_id)));
drop policy if exists blk_member on table_blocks;   create policy blk_member on table_blocks for all using (exists (select 1 from dining_tables t where t.id = table_id and is_member(t.restaurant_id))) with check (exists (select 1 from dining_tables t where t.id = table_id and is_member(t.restaurant_id)));
drop policy if exists clo_member on closures;       create policy clo_member on closures for all using (is_member(restaurant_id)) with check (is_member(restaurant_id));
drop policy if exists fo_see on food_orders;        create policy fo_see on food_orders for select using (can_see_reservation(reservation_id));
drop policy if exists oi_see on order_items;        create policy oi_see on order_items for select using (exists (select 1 from food_orders o where o.id = order_id and can_see_reservation(o.reservation_id)));
drop policy if exists pay_see on payments;          create policy pay_see on payments for select using (exists (select 1 from food_orders o where o.id = order_id and can_see_reservation(o.reservation_id)));
drop policy if exists push_own on push_subscriptions; create policy push_own on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists audit_admin on audit_log;     create policy audit_admin on audit_log for select using (is_admin());
drop policy if exists notif_admin on notifications; create policy notif_admin on notifications for select using (is_admin());
drop policy if exists admin_partners on restaurant_partners; create policy admin_partners on restaurant_partners for select using (is_admin());

-- Viešai matomi tik nejautrūs partnerio nustatymai (klientų duomenų nėra)
create or replace view partner_public as
  select restaurant_id, reservations_enabled, preorder_enabled, duration_min, cancel_before_min, preorder_deadline_min, max_party, cancellation_policy
  from restaurant_partners where status = 'approved';
grant select on partner_public to anon, authenticated;

-- ---------- Teisės vykdyti funkcijas ----------
-- Supabase pagal nutylėjimą leidžia anon ir authenticated vykdyti visas funkcijas, todėl atimame aiškiai.
revoke execute on function expire_holds(), find_table(uuid,tstzrange,int,text), audit(text,text,uuid,jsonb), notify(text,text,text,text), notify_members(uuid,text,text,text), sync_listing() from public, anon, authenticated;
revoke execute on function hold_reservation(uuid,timestamptz,int,text), confirm_reservation(uuid,text,text,text,jsonb), cancel_reservation(uuid), respond_reservation(uuid,boolean),
  set_order_status(uuid,order_status), register_partner(uuid), register_new_restaurant(text,text,float8,float8,text), add_staff(uuid,text), partner_update_settings(uuid,jsonb), admin_set_partner_status(uuid,text) from public, anon;
grant execute on function hold_reservation(uuid,timestamptz,int,text), confirm_reservation(uuid,text,text,text,jsonb), cancel_reservation(uuid), respond_reservation(uuid,boolean),
  set_order_status(uuid,order_status), register_partner(uuid), register_new_restaurant(text,text,float8,float8,text), add_staff(uuid,text), partner_update_settings(uuid,jsonb), admin_set_partner_status(uuid,text) to authenticated;
grant execute on function available_slots(uuid,date,int,text) to anon, authenticated;
grant select on test_restaurants to anon, authenticated;

-- Tiesioginiai pakeitimai restorano dashboard'e (Supabase Realtime gerbia RLS)
do $$ begin if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
  begin alter publication supabase_realtime add table reservations, food_orders; exception when duplicate_object then null; end; end if; end $$;
