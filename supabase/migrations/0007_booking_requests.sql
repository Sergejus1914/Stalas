-- STALAS 0007: rezervacijų užklausos restoranams, kurie dar nėra STALAS partneriai.
-- Svečias pateikia užklausą (data, laikas, svečių skaičius, kontaktai) ne vėliau kaip likus 2 val. iki vizito.
-- Laisvų laikų sistema neišgalvoja: administratorius paskambina ar parašo restoranui ir pažymi, ar restoranas patvirtino.
-- Paleiskite Supabase SQL Editor po 0005 ir 0006. Galima paleisti kelis kartus.

create table if not exists booking_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  place_id text not null check (place_id ~ '^[nwr][0-9]+$'),
  place_name text not null,
  place_address text,
  place_city text,
  place_phone text,
  place_email text,
  place_web text,
  want_at timestamptz not null,
  party int not null check (party between 1 and 20),
  contact_name text,
  contact_phone text,
  note text,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  admin_note text,
  informed boolean not null default false, -- svečias atšaukė patvirtintą užklausą ir restoranui jau pranešta
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid
);
create index if not exists booking_requests_user on booking_requests (user_id, created_at desc);
create index if not exists booking_requests_open on booking_requests (status, want_at);
alter table booking_requests enable row level security;
drop policy if exists br_read on booking_requests;
create policy br_read on booking_requests for select using (user_id = auth.uid() or is_admin());
revoke all on booking_requests from public, anon, authenticated;
grant select on booking_requests to authenticated; -- rašoma tik per funkcijas žemiau

create or replace function admin_email() returns text language sql stable security definer set search_path = public as $$
  select u.email from admin_users a join auth.users u on u.id = a.user_id where u.email is not null order by a.role limit 1 $$;

create or replace function request_booking(p_place text, p_name text, p_address text, p_city text, p_place_phone text, p_place_email text, p_place_web text,
  p_at timestamptz, p_party int, p_contact_name text, p_contact_phone text, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); rid uuid; ph text := regexp_replace(coalesce(p_contact_phone, ''), '\s', '', 'g');
begin
  if u is null then raise exception 'not_authenticated'; end if;
  if coalesce(p_place, '') !~ '^[nwr][0-9]+$' or length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_place'; end if;
  -- Kontaktų gali ir nebūti: administratorius juos susiranda pats ir paskambina restoranui.
  if p_at is null or p_at < now() + interval '2 hours' then raise exception 'too_soon'; end if;
  if p_at > now() + interval '60 days' then raise exception 'too_far'; end if;
  if p_party is null or p_party not between 1 and 20 then raise exception 'invalid_party'; end if;
  if length(trim(coalesce(p_contact_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if ph !~ '^(\+370|0|8)6\d{7}$' then raise exception 'invalid_phone'; end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'note_too_long'; end if;
  if (select count(*) from booking_requests where user_id = u and status = 'requested' and want_at > now()) >= 3
     or (select count(*) from booking_requests where user_id = u and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many_requests'; end if;
  insert into booking_requests (user_id, place_id, place_name, place_address, place_city, place_phone, place_email, place_web, want_at, party, contact_name, contact_phone, note)
    values (u, p_place, left(trim(p_name), 200), left(p_address, 300), left(p_city, 100), left(p_place_phone, 100), left(p_place_email, 200), left(p_place_web, 300),
            p_at, p_party, left(trim(p_contact_name), 100), ph, nullif(left(trim(coalesce(p_note, '')), 500), ''))
    returning id into rid;
  perform notify('booking_request', admin_email(), 'Nauja rezervacijos užklausa: ' || left(trim(p_name), 200),
    format('%s, svečių: %s, %s. Restoranas: %s', vilnius(p_at), p_party, left(trim(p_contact_name), 100), coalesce(nullif(trim(p_place_phone), ''), nullif(trim(p_place_email), ''), p_place_web)));
  perform audit('booking_request.create', 'booking_request', rid, jsonb_build_object('place', p_place));
  return rid;
end $$;

create or replace function cancel_booking_request(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare b booking_requests;
begin
  select * into b from booking_requests where id = p_id for update;
  if not found or b.user_id is distinct from auth.uid() then raise exception 'not_found'; end if;
  if b.status not in ('requested', 'confirmed') or b.want_at < now() then raise exception 'not_cancellable'; end if;
  update booking_requests set status = 'cancelled', handled_at = coalesce(handled_at, now()) where id = p_id;
  if b.status = 'confirmed' then
    perform notify('booking_request', admin_email(), 'Svečias atšaukė patvirtintą rezervaciją: ' || b.place_name,
      format('%s, svečių: %s. Praneškite restoranui: %s', vilnius(b.want_at), b.party, coalesce(b.place_phone, b.place_email, b.place_web)));
  end if;
  perform audit('booking_request.cancel', 'booking_request', p_id, '{}');
end $$;

-- Administratorius pažymi restorano atsakymą: confirmed, declined arba informed (restoranui pranešta apie atšaukimą)
create or replace function admin_set_booking_request(p_id uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_status = 'informed' then
    update booking_requests set informed = true where id = p_id and status = 'cancelled' and handled_by is not null;
  elsif p_status in ('confirmed', 'declined') then
    update booking_requests set status = p_status, admin_note = nullif(left(trim(coalesce(p_note, '')), 300), ''), handled_at = now(), handled_by = auth.uid()
      where id = p_id and (status = 'requested' or (status = 'confirmed' and p_status = 'declined'));
  else raise exception 'invalid_status'; end if;
  if not found then raise exception 'not_found'; end if;
  perform audit('booking_request.' || p_status, 'booking_request', p_id, '{}');
end $$;

-- „Ištrinti mano duomenis“ dabar apima ir užklausas
create or replace function forget_me() returns int language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r record; n int; m int;
begin
  if u is null then raise exception 'not_authenticated'; end if;
  for r in select id, restaurant_id, during from reservations where customer_id = u and status in ('pending', 'confirmed') and upper(during) > now() loop
    update reservations set status = 'cancelled' where id = r.id;
    update food_orders set status = 'cancelled' where reservation_id = r.id and status <> 'served';
    perform notify_members(r.restaurant_id, 'reservation_cancelled', 'Rezervacija atšaukta: ' || vilnius(lower(r.during)), 'Klientas ištrynė savo duomenis ir atšaukė rezervaciją');
  end loop;
  update reservations set contact_name = null, contact_phone = null, note = null, customer_id = null where customer_id = u;
  get diagnostics n = row_count;
  update booking_requests set status = 'cancelled', handled_at = coalesce(handled_at, now()) where user_id = u and status in ('requested', 'confirmed') and want_at > now();
  update booking_requests set contact_name = null, contact_phone = null, note = null, user_id = null where user_id = u;
  get diagnostics m = row_count;
  delete from push_subscriptions where user_id = u;
  delete from customers where id = u;
  perform audit('customer.forget', 'customer', null, jsonb_build_object('reservations', n, 'requests', m));
  begin delete from auth.users where id = u; exception when others then null; end;
  return n + m;
end $$;

create or replace function anonymize_old_reservations(p_days int default 365) returns int language plpgsql security definer set search_path = public as $$
declare n int; m int;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_days < 30 then raise exception 'too_short'; end if;
  update reservations set contact_name = null, contact_phone = null, note = null
    where upper(during) < now() - make_interval(days => p_days) and (contact_name is not null or contact_phone is not null or note is not null);
  get diagnostics n = row_count;
  update booking_requests set contact_name = null, contact_phone = null, note = null
    where want_at < now() - make_interval(days => p_days) and (contact_name is not null or contact_phone is not null or note is not null);
  get diagnostics m = row_count;
  perform audit('privacy.anonymize', 'reservation', null, jsonb_build_object('days', p_days, 'rows', n, 'requests', m));
  return n + m;
end $$;

-- Svetainė pagal šią funkciją sužino, ar užklausos įjungtos (be klaidų naršyklės konsolėje)
create or replace function booking_requests_enabled() returns boolean language sql stable as $$ select true $$;
grant execute on function booking_requests_enabled() to anon, authenticated;

revoke execute on function admin_email() from public, anon, authenticated;
revoke execute on function request_booking(text,text,text,text,text,text,text,timestamptz,int,text,text,text), cancel_booking_request(uuid), admin_set_booking_request(uuid,text,text), forget_me(), anonymize_old_reservations(int) from public, anon;
grant execute on function request_booking(text,text,text,text,text,text,text,timestamptz,int,text,text,text), cancel_booking_request(uuid), admin_set_booking_request(uuid,text,text), forget_me(), anonymize_old_reservations(int) to authenticated;
