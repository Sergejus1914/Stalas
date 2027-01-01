-- STALAS 4: restoranų prisijungimas prie platformos ir administratoriaus įrankiai.

alter table restaurant_partners add column if not exists requested_at timestamptz not null default now();

-- Anoniminiai lankytojai (klientai be registracijos) negali registruoti restoranų.
create or replace function is_registered() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users where id = auth.uid() and not coalesce(is_anonymous, false)) $$;

create or replace function register_partner(p_r uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_registered() then raise exception 'login_required'; end if;
  if not exists (select 1 from restaurants where id = p_r and active and not is_test) then raise exception 'not_found'; end if;
  if exists (select 1 from restaurant_partners where restaurant_id = p_r) then raise exception 'already_claimed'; end if;
  insert into restaurant_partners (restaurant_id, owner_id) values (p_r, auth.uid());
  insert into restaurant_members (restaurant_id, user_id, role) values (p_r, auth.uid(), 'owner');
  perform audit('partner.register', 'restaurant', p_r);
  perform notify('partner_request', (select u.email from admin_users a join auth.users u on u.id = a.user_id where u.email is not null order by a.role limit 1),
    'Nauja restorano registracija', (select name from restaurants where id = p_r));
end $$;

-- „Tai mano restoranas“ žemėlapyje esančiam (OpenStreetMap) restoranui
create or replace function claim_osm_restaurant(p_osm_id text, p_name text, p_address text, p_lat float8, p_lon float8, p_category text default 'restaurant') returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_registered() then raise exception 'login_required'; end if;
  if coalesce(p_osm_id, '') !~ '^[nwr][0-9]+$' then raise exception 'invalid_osm_id'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if p_lat not between 54.567 and 54.832 or p_lon not between 25.02 and 25.48 then raise exception 'outside_vilnius'; end if;
  insert into restaurants (source, source_id, name, category, address, location, status)
    values ('osm', p_osm_id, left(trim(p_name), 200), coalesce(nullif(p_category, ''), 'restaurant'), left(p_address, 300), st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography, 'listed')
    on conflict (source, source_id) do nothing;
  select id into rid from restaurants where source = 'osm' and source_id = p_osm_id;
  perform register_partner(rid);
  return rid;
end $$;

create or replace function register_new_restaurant(p_name text, p_address text, p_lat float8, p_lon float8, p_category text default 'restaurant') returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_registered() then raise exception 'login_required'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if p_lat not between 54.567 and 54.832 or p_lon not between 25.02 and 25.48 then raise exception 'outside_vilnius'; end if;
  insert into restaurants (source, source_id, name, category, address, location, status)
    values ('partner', gen_random_uuid()::text, trim(p_name), p_category, p_address, st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography, 'listed') returning id into rid;
  perform register_partner(rid);
  return rid;
end $$;

-- Administratoriui: partnerių užklausos su savininko el. paštu
create or replace function admin_partner_requests() returns table (restaurant_id uuid, name text, address text, status text, reservations_enabled boolean, requested_at timestamptz, owner_email text, is_test boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return query select p.restaurant_id, r.name, r.address, p.status, p.reservations_enabled, p.requested_at, u.email::text, r.is_test
    from restaurant_partners p join restaurants r on r.id = p.restaurant_id left join auth.users u on u.id = p.owner_id
    order by (p.status = 'pending') desc, p.requested_at desc;
end $$;

-- Administratoriui: platformos suvestinė
create or replace function admin_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'partners', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from restaurant_partners group by status) x),
    'reservations_30d', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status::text, count(*) n from reservations where hold_expires_at is null and created_at > now() - interval '30 days' group by status) x),
    'preorders_30d_cents', (select coalesce(sum(o.total_cents), 0) from food_orders o join reservations r on r.id = o.reservation_id where o.status <> 'cancelled' and r.created_at > now() - interval '30 days'),
    'registered_users', (select count(*) from auth.users where not coalesce(is_anonymous, false)),
    'guest_customers', (select count(*) from auth.users where coalesce(is_anonymous, false)),
    'unsent_emails', (select count(*) from notifications where sent_at is null),
    'recent', (select coalesce(jsonb_agg(x), '[]') from (select at, action, entity from audit_log order by at desc limit 15) x));
end $$;

-- Darbo laikas išsaugomas vienu veiksmu: [{"weekday":1,"opens":"11:00","closes":"22:00"}, ...]
create or replace function set_hours(p_r uuid, p_hours jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_r) then raise exception 'forbidden'; end if;
  if exists (select 1 from jsonb_array_elements(p_hours) h where (h->>'weekday')::int not between 0 and 6 or (h->>'closes')::time <= (h->>'opens')::time) then raise exception 'invalid_hours'; end if;
  delete from restaurant_hours where restaurant_id = p_r;
  insert into restaurant_hours (restaurant_id, weekday, opens, closes)
    select p_r, (h->>'weekday')::smallint, (h->>'opens')::time, (h->>'closes')::time from jsonb_array_elements(p_hours) h;
  perform audit('partner.hours', 'restaurant', p_r, p_hours);
end $$;

revoke execute on function claim_osm_restaurant(text,text,text,float8,float8,text), admin_partner_requests(), admin_stats(), set_hours(uuid,jsonb) from public, anon;
grant execute on function claim_osm_restaurant(text,text,text,float8,float8,text), admin_partner_requests(), admin_stats(), set_hours(uuid,jsonb), register_partner(uuid), register_new_restaurant(text,text,float8,float8,text) to authenticated;
grant execute on function is_registered() to anon, authenticated;
