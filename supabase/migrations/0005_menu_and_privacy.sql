-- STALAS 5: patiekalų nuotraukos, meniu importas ir asmens duomenų apsauga (BDAR).
alter table menu_items add column if not exists image_url text;

-- Ar prisijungęs vartotojas dirba restorane, kurio ID yra tekstas (aplanko pavadinimas saugykloje)
create or replace function is_member_text(r text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from restaurant_members where user_id = auth.uid() and restaurant_id::text = r) $$;
grant execute on function is_member_text(text) to anon, authenticated;

-- Viešas nuotraukų aplankas: iki 5 MB, tik JPEG, PNG ir WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Kelias saugykloje: <restorano ID>/<failas>. Keisti gali tik to restorano darbuotojai.
drop policy if exists "stalas menu photos read" on storage.objects;
drop policy if exists "stalas menu photos insert" on storage.objects;
drop policy if exists "stalas menu photos update" on storage.objects;
drop policy if exists "stalas menu photos delete" on storage.objects;
create policy "stalas menu photos read" on storage.objects for select using (bucket_id = 'menu-photos');
create policy "stalas menu photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-photos' and public.is_member_text((storage.foldername(name))[1]));
create policy "stalas menu photos update" on storage.objects for update to authenticated
  using (bucket_id = 'menu-photos' and public.is_member_text((storage.foldername(name))[1]))
  with check (bucket_id = 'menu-photos' and public.is_member_text((storage.foldername(name))[1]));
create policy "stalas menu photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-photos' and public.is_member_text((storage.foldername(name))[1]));

-- Meniu importas: daug patiekalų vienu veiksmu. p_items: [{"name":"...","price_cents":1250,"course":"main","description":"...","allergens":["pienas"]}]
create or replace function import_menu(p_r uuid, p_items jsonb) returns int language plpgsql security definer set search_path = public as $$
declare mid uuid; n int;
begin
  if not is_member(p_r) then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'empty_import'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'import_too_large'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
             where length(trim(coalesce(i->>'name', ''))) < 2 or length(i->>'name') > 200
                or coalesce((i->>'price_cents')::int, -1) not between 0 and 100000
                or coalesce(i->>'course', '') not in ('starter', 'main', 'dessert', 'drink')) then
    raise exception 'invalid_import';
  end if;
  select id into mid from menus where restaurant_id = p_r order by name limit 1;
  if mid is null then insert into menus (restaurant_id, name) values (p_r, 'Meniu') returning id into mid; end if;
  insert into menu_items (menu_id, name, description, price_cents, course, allergens)
    select mid, trim(i->>'name'), nullif(left(trim(coalesce(i->>'description', '')), 500), ''), (i->>'price_cents')::int, i->>'course',
           coalesce(array(select left(trim(a), 40) from jsonb_array_elements_text(coalesce(i->'allergens', '[]')) a where trim(a) <> ''), '{}')
    from jsonb_array_elements(p_items) i;
  get diagnostics n = row_count;
  perform audit('menu.import', 'restaurant', p_r, jsonb_build_object('items', n));
  return n;
end $$;
revoke execute on function import_menu(uuid, jsonb) from public, anon;
grant execute on function import_menu(uuid, jsonb) to authenticated;

-- ---------- Asmens duomenų apsauga (BDAR) ----------
-- Klientas ištrina savo duomenis: būsimos rezervacijos atšaukiamos (restoranas informuojamas),
-- visose rezervacijose pašalinamas vardas, telefonas ir pastabos, ištrinama kliento paskyra.
create or replace function forget_me() returns int language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); r record; n int;
begin
  if u is null then raise exception 'not_authenticated'; end if;
  for r in select id, restaurant_id, during from reservations where customer_id = u and status in ('pending', 'confirmed') and upper(during) > now() loop
    update reservations set status = 'cancelled' where id = r.id;
    update food_orders set status = 'cancelled' where reservation_id = r.id and status <> 'served';
    perform notify_members(r.restaurant_id, 'reservation_cancelled', 'Rezervacija atšaukta: ' || vilnius(lower(r.during)), 'Klientas ištrynė savo duomenis ir atšaukė rezervaciją');
  end loop;
  update reservations set contact_name = null, contact_phone = null, note = null, customer_id = null where customer_id = u;
  get diagnostics n = row_count;
  delete from push_subscriptions where user_id = u;
  delete from customers where id = u;
  perform audit('customer.forget', 'customer', null, jsonb_build_object('reservations', n));
  begin delete from auth.users where id = u; exception when others then null; end; -- jei neleidžiama, lieka tuščia anoniminė paskyra be duomenų
  return n;
end $$;

-- Administratorius: pašalina kontaktus iš senų rezervacijų (pagal nutylėjimą senesnių nei 12 mėn.)
create or replace function anonymize_old_reservations(p_days int default 365) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_days < 30 then raise exception 'too_short'; end if;
  update reservations set contact_name = null, contact_phone = null, note = null
    where upper(during) < now() - make_interval(days => p_days) and (contact_name is not null or contact_phone is not null or note is not null);
  get diagnostics n = row_count;
  perform audit('privacy.anonymize', 'reservation', null, jsonb_build_object('days', p_days, 'rows', n));
  return n;
end $$;

revoke execute on function forget_me(), anonymize_old_reservations(int) from public, anon;
grant execute on function forget_me(), anonymize_old_reservations(int) to authenticated;
