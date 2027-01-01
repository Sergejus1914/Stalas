-- STALAS 3: aiškios prieigos teisės.
-- Naujuose Supabase projektuose naujos lentelės automatiškai NEatveriamos anon/authenticated rolėms,
-- todėl teises suteikiame aiškiai. Kurios eilutės matomos, vis tiek nusprendžia RLS taisyklės.
grant usage on schema public to anon, authenticated;

-- Viešai skaitoma informacija (restoranai, meniu, darbo laikas)
grant select on restaurants, restaurant_hours, restaurant_photos, menus, menu_items to anon, authenticated;
grant select on public_restaurants, test_restaurants, partner_public to anon, authenticated;

-- Prisijungusiems: kiekvienas mato tik tai, ką leidžia RLS (savo rezervacijas, savo restorano duomenis)
grant select on reservations, food_orders, order_items, payments, customers, dining_tables, restaurant_partners,
  restaurant_members, table_blocks, closures, notifications, audit_log, import_runs, api_errors to authenticated;
grant insert, update on customers to authenticated;
grant insert, update, delete on dining_tables, restaurant_hours, menus, menu_items, table_blocks, closures, push_subscriptions to authenticated;
grant select on push_subscriptions to authenticated;
grant insert, update, delete on restaurants to authenticated; -- RLS leidžia tik administratoriui

-- Funkcijos, kurias naudoja RLS taisyklės ir svetainė
grant execute on function is_admin(), is_member(uuid), is_owner(uuid), can_see_reservation(uuid) to anon, authenticated;
grant execute on function available_slots(uuid,date,int,text), restaurants_in_bbox(float8,float8,float8,float8,text,int) to anon, authenticated;
grant execute on function hold_reservation(uuid,timestamptz,int,text), confirm_reservation(uuid,text,text,text,jsonb), cancel_reservation(uuid), respond_reservation(uuid,boolean),
  set_order_status(uuid,order_status), register_partner(uuid), register_new_restaurant(text,text,float8,float8,text), add_staff(uuid,text), partner_update_settings(uuid,jsonb), admin_set_partner_status(uuid,text) to authenticated;
