-- BANDOMASIS restoranas rezervacijoms išbandyti. Pažymėtas is_test = true:
-- tarp tikrųjų restoranų jis nerodomas, matomas tik svetainėje įjungus „Demo“.
-- Galima paleisti kelis kartus (nesidubliuoja). Paleiskite Supabase SQL Editor.

insert into restaurants (source, source_id, name, category, cuisine, address, opening_hours, location, is_test)
values ('test', 'demo-1', 'TEST: Stalas bandomasis restoranas', 'restaurant', '{lithuanian,european}', 'Gedimino pr. 9 (bandymas)', 'Mo-Su 11:00-23:00',
        st_setsrid(st_makepoint(25.2797, 54.6872), 4326)::geography, true)
on conflict (source, source_id) do update set is_test = true, active = true;

do $$
declare rid uuid; mid uuid;
begin
  select id into rid from restaurants where source = 'test' and source_id = 'demo-1';

  insert into restaurant_partners (restaurant_id, status, approved_at, reservations_enabled, auto_confirm, preorder_enabled,
                                   min_notice_min, preorder_deadline_min, cancel_before_min, duration_min, slot_step_min, cancellation_policy)
  values (rid, 'approved', now(), true, true, true, 30, 60, 60, 120, 30, 'Nemokamai atšaukti galima iki 1 val. prieš vizitą.')
  on conflict (restaurant_id) do update set status = 'approved', reservations_enabled = true, preorder_enabled = true;

  if not exists (select 1 from dining_tables where restaurant_id = rid) then
    insert into dining_tables (restaurant_id, label, seats, area) values
      (rid, 'Staliukas 1', 2, 'Salė'), (rid, 'Staliukas 2', 2, 'Salė'), (rid, 'Staliukas 3', 4, 'Salė'),
      (rid, 'Staliukas 4', 4, 'Terasa'), (rid, 'Staliukas 5', 6, 'Salė');
  end if;

  insert into restaurant_hours (restaurant_id, weekday, opens, closes)
    select rid, wd, '11:00', '23:00' from generate_series(0, 6) wd
  on conflict do nothing;

  if not exists (select 1 from menus where restaurant_id = rid) then
    insert into menus (restaurant_id, name) values (rid, 'Meniu') returning id into mid;
    insert into menu_items (menu_id, name, description, price_cents, course, allergens) values
      (mid, 'Burata su pomidorais', 'Bandomasis patiekalas', 900, 'starter', '{pienas}'),
      (mid, 'Šalti burokėlių barščiai', 'Bandomasis patiekalas', 650, 'starter', '{pienas}'),
      (mid, 'Antienos krūtinėlė', 'Bandomasis patiekalas', 1900, 'main', '{}'),
      (mid, 'Grybų rizotas', 'Bandomasis patiekalas, vegetariškas', 1500, 'main', '{pienas}'),
      (mid, 'Šokoladinis fondanas', 'Bandomasis patiekalas', 700, 'dessert', '{pienas,kiaušiniai,glitimas}'),
      (mid, 'Naminis limonadas', 'Bandomasis gėrimas', 400, 'drink', '{}');
  end if;
end $$;

select r.name, r.status, r.is_test, (select count(*) from dining_tables where restaurant_id = r.id) as staliukai
from restaurants r where source = 'test' and source_id = 'demo-1';
