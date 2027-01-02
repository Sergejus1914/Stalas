-- STALAS rezervacijų testai. Vykdyti TIK vietinėje duomenų bazėje po local_supabase_stub.sql, 0001 ir 0002.
-- Kiekvienas testas vykdomas kaip konkretus vartotojas (anon / authenticated su savo ID), todėl tikrinamas ir RLS.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

\set oa  '00000000-0000-0000-0000-00000000000a'
\set ob  '00000000-0000-0000-0000-00000000000b'
\set c1  '00000000-0000-0000-0000-0000000000c1'
\set c2  '00000000-0000-0000-0000-0000000000c2'
\set c3  '00000000-0000-0000-0000-0000000000c3'
\set adm '00000000-0000-0000-0000-0000000000ad'
\set np  '00000000-0000-0000-0000-0000000000e1'
\set rA  '10000000-0000-0000-0000-00000000000a'
\set rB  '10000000-0000-0000-0000-00000000000b'
\set rD  '10000000-0000-0000-0000-00000000000d'
\set rE  '10000000-0000-0000-0000-00000000000e'
\set mA  '20000000-0000-0000-0000-00000000000a'
\set i1  '30000000-0000-0000-0000-000000000001'
\set i2  '30000000-0000-0000-0000-000000000002'
\set i3  '30000000-0000-0000-0000-000000000003'

\set AS_PG   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'','''',false); end $$;'
\set AS_ANON 'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'','''',false); end $$; set role anon;'
\set AS_OA   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-00000000000a'',false); end $$; set role authenticated;'
\set AS_OB   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-00000000000b'',false); end $$; set role authenticated;'
\set AS_C1   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-0000000000c1'',false); end $$; set role authenticated;'
\set AS_C2   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-0000000000c2'',false); end $$; set role authenticated;'
\set AS_C3   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-0000000000c3'',false); end $$; set role authenticated;'
\set AS_ADM  'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-0000000000ad'',false); end $$; set role authenticated;'
\set AS_NP   'reset role; do $$ begin perform set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-0000000000e1'',false); end $$; set role authenticated;'

-- ---------- Pagalbinės testų funkcijos ----------
:AS_PG
create schema if not exists t;
create or replace function t.ok(c boolean, label text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', label; end if; raise notice 'PASS: %', label; end $$;
create or replace function t.err(q text, expected text, label text) returns void language plpgsql as $$
begin
  begin execute q;
  exception when others then
    if sqlerrm like expected or sqlerrm ~ expected then raise notice 'PASS: % (klaida: %)', label, sqlerrm; return; end if;
    raise exception 'FAIL: % - tikėtasi "%", gauta "%"', label, expected, sqlerrm;
  end;
  raise exception 'FAIL: % - tikėtasi klaidos "%", bet pavyko', label, expected;
end $$;
create or replace function t.none(q text, label text) returns void language plpgsql as $$
declare n int;
begin
  begin execute 'select count(*) from ('||q||') x' into n;
  exception when insufficient_privilege then raise notice 'PASS: % (prieiga uždrausta)', label; return; end;
  if n <> 0 then raise exception 'FAIL: % (% eil.)', label, n; end if;
  raise notice 'PASS: % (0 eil.)', label;
end $$;
create or replace function t.try(q text) returns void language plpgsql as $$
begin execute q; exception when insufficient_privilege then null; end $$;
grant usage on schema t to anon, authenticated; grant execute on all functions in schema t to anon, authenticated;

-- ---------- Duomenys ----------
select ((now() at time zone 'Europe/Vilnius')::date + 3) as d \gset
select extract(dow from :'d'::date)::int as dow \gset
select (:'d'::date + time '19:00') at time zone 'Europe/Vilnius' as s19,
       (:'d'::date + time '17:00') at time zone 'Europe/Vilnius' as s17,
       (:'d'::date + time '18:00') at time zone 'Europe/Vilnius' as s18,
       (:'d'::date + time '20:00') at time zone 'Europe/Vilnius' as s20,
       (:'d'::date + time '16:00') at time zone 'Europe/Vilnius' as s16,
       (:'d'::date + time '15:00') at time zone 'Europe/Vilnius' as s15,
       (:'d'::date + time '13:00') at time zone 'Europe/Vilnius' as s13 \gset

insert into auth.users(id,email) values (:'oa','owner.a@test.lt'),(:'ob','owner.b@test.lt'),(:'c1','klientas1@test.lt'),(:'c2',null),(:'c3','k3@test.lt'),(:'adm','admin@test.lt'),(:'np','naujas@test.lt');
insert into admin_users values (:'adm','owner');
insert into restaurants (id,source,source_id,name,category,location,is_test) values
 (:'rA','test','A','TEST restoranas A','restaurant', st_setsrid(st_makepoint(25.28,54.68),4326)::geography, true),
 (:'rB','test','B','TEST restoranas B','restaurant', st_setsrid(st_makepoint(25.27,54.69),4326)::geography, true),
 (:'rD','test','D','TEST restoranas D','restaurant', st_setsrid(st_makepoint(25.29,54.685),4326)::geography, true),
 (:'rE','osm','n999','Tikras OSM restoranas','restaurant', st_setsrid(st_makepoint(25.26,54.70),4326)::geography, false);
insert into restaurant_partners (restaurant_id, owner_id, status, reservations_enabled, auto_confirm, preorder_enabled, min_notice_min) values
 (:'rA', :'oa', 'approved', true, true, true, 60), (:'rB', :'ob', 'approved', true, false, false, 60), (:'rD', :'oa', 'approved', true, true, false, 60);
insert into restaurant_members values (:'rA',:'oa','owner'),(:'rB',:'ob','owner'),(:'rD',:'oa','owner');
insert into dining_tables (restaurant_id,label,seats,area) values (:'rA','A1',2,'salė'),(:'rA','A2',4,'terasa'),(:'rB','B1',4,'salė'),(:'rD','D1',2,'salė');
insert into restaurant_hours select r, wd, '12:00','22:00' from unnest(array[:'rA',:'rB',:'rD']::uuid[]) r, generate_series(0,6) wd;
insert into menus(id,restaurant_id,name) values (:'mA',:'rA','Meniu');
insert into menu_items(id,menu_id,name,price_cents,course,available) values (:'i1',:'mA','Burata',900,'starter',true),(:'i2',:'mA','Antiena',1900,'main',true),(:'i3',:'mA','Išparduota',500,'main',false);
select id as ta1 from dining_tables where label='A1' \gset
select t.ok((select status::text from restaurants where id=:'rA')='reservations', 'Patvirtintas partneris su įjungtomis rezervacijomis pažymimas žemėlapyje kaip priimantis rezervacijas');

\echo '--- 1. Matomumas ir anoniminis lankytojas'
:AS_ANON
select t.ok((select count(*) from public_restaurants where id = :'rA')=0, 'Bandomasis restoranas nerodomas tarp tikrųjų restoranų');
select t.ok((select count(*) from public_restaurants where id = :'rE')=1, 'Tikras restoranas rodomas');
select t.ok((select count(*) from test_restaurants)=3, 'Bandomieji restoranai matomi tik atskirame sąraše');
select t.ok(exists(select 1 from available_slots(:'rA', :'d', 2) where slot = :'s19'), 'Neprisijungęs lankytojas mato laisvą 19:00');
select t.none('select 1 from reservations', 'Neprisijungęs lankytojas nemato jokių rezervacijų');
select t.err(format('select * from hold_reservation(%L,%L,2)', :'rA', :'s19'), '%permission denied%', 'Neprisijungęs negali užsakyti (reikia prisijungti)');
select t.err('select expire_holds()', '%permission denied%', 'Vidinės funkcijos neprieinamos');

\echo '--- 2. Sėkminga rezervacija su išankstiniu užsakymu'
:AS_C1
select reservation_id as h1 from hold_reservation(:'rA', :'s19', 2) \gset
select t.ok(confirm_reservation(:'h1','Jonas Jonaitis','+370 612 34567','Gimtadienis',
  jsonb_build_array(jsonb_build_object('item_id',:'i1','qty',2,'serve_at',:'s19'::timestamptz + interval '10 min'),
                    jsonb_build_object('item_id',:'i2','qty',2,'serve_at',:'s19'::timestamptz + interval '30 min')))='confirmed',
  'Rezervacija patvirtinta automatiškai ir išsaugota su išankstiniu užsakymu');
select t.ok((select total_cents from food_orders where reservation_id=:'h1')=5600, 'Užsakymo suma apskaičiuota duomenų bazėje: 2 × 9 € + 2 × 19 € = 56 €');
select t.ok((select count(*) from payments)=0, 'Užsakymas nepažymėtas kaip apmokėtas (mokėjimai atskirai)');
select reservation_id as h2 from hold_reservation(:'rA', :'s13', 2) \gset
select t.err(format('select confirm_reservation(%L,%L,%L,null,%L)', :'h2','Jonas','861234567', jsonb_build_array(jsonb_build_object('item_id',:'i3','qty',1,'serve_at',:'s13'::timestamptz + interval '10 min'))), 'item_unavailable', 'Negalima užsakyti nepasiekiamo patiekalo');
select t.err(format('select confirm_reservation(%L,%L,%L,null,%L)', :'h2','Jonas','861234567', jsonb_build_array(jsonb_build_object('item_id',:'i1','qty',1,'serve_at',:'s13'::timestamptz + interval '3 hours'))), 'invalid_serve_time', 'Patiekimo laikas turi būti vizito metu');
select t.err(format('select confirm_reservation(%L,%L,%L)', :'h2','Jonas','12345'), 'invalid_phone', 'Neteisingas telefono numeris atmetamas');
select t.ok(confirm_reservation(:'h2','Jonas Jonaitis','861234567')='confirmed', 'Rezervacija be maisto užsakymo (nemokama)');

\echo '--- 3. Du klientai tam pačiam laikui'
:AS_C2
select reservation_id as h3 from hold_reservation(:'rA', :'s19', 2) \gset
select t.ok(confirm_reservation(:'h3','Ona Onaitė','+37061111111')='confirmed', 'Antras klientas gauna kitą laisvą staliuką tuo pačiu laiku');
:AS_C3
select t.ok(not exists(select 1 from available_slots(:'rA', :'d', 2) where slot = :'s19'), '19:00 nebėra tarp laisvų laikų, kai abu staliukai užimti');
select t.ok(not exists(select 1 from available_slots(:'rA', :'d', 2) where slot = :'s18'), '18:00 irgi užimta (vizitas trunka 2 val.)');
select t.ok(exists(select 1 from available_slots(:'rA', :'d', 2) where slot = :'s17'), '17:00 laisva (baigiasi lygiai 19:00)');
select t.err(format('select * from hold_reservation(%L,%L,2)', :'rA', :'s19'), 'slot_unavailable', 'Trečias klientas negali užsakyti užimto laiko');
select t.err(format('select * from hold_reservation(%L,%L,5)', :'rA', :'s17'), 'slot_unavailable', 'Nėra staliuko 5 žmonėms');
:AS_PG
select t.err(format('insert into reservations (restaurant_id,table_id,party_size,during,status) select %L, table_id, 2, during, ''confirmed'' from reservations where id=%L', :'rA', :'h1'),
  '%no_double_booking%', 'Duomenų bazė atmeta persidengiančią rezervaciją net ir apėjus programą');
select t.ok((select count(distinct table_id) from reservations where restaurant_id=:'rA' and during @> :'s19'::timestamptz and status='confirmed')=2, 'Du klientai 19:00 sėdi prie skirtingų staliukų');

\echo '--- 4. Laikino užrezervavimo galiojimas (5 min.)'
:AS_C3
select reservation_id as h4 from hold_reservation(:'rD', :'s15', 2) \gset
select t.ok(not exists(select 1 from available_slots(:'rD', :'d', 2) where slot = :'s15'), 'Kol klientas pildo formą, laikas užrezervuotas');
:AS_PG
update reservations set hold_expires_at = now() - interval '1 minute' where id = :'h4';
:AS_C1
select t.ok(exists(select 1 from available_slots(:'rD', :'d', 2) where slot = :'s15'), 'Nebaigtas užsakymas po 5 min. atlaisvina laiką');
select reservation_id as h5 from hold_reservation(:'rD', :'s15', 2) \gset
:AS_PG
select t.ok((select status::text from reservations where id=:'h4')='cancelled', 'Pasibaigęs užrezervavimas pažymimas atšauktu');
:AS_C3
select t.err(format('select confirm_reservation(%L,%L,%L)', :'h4','Petras','861234567'), 'hold_expired', 'Negalima patvirtinti pasibaigusio užrezervavimo');
:AS_C1
select t.ok(confirm_reservation(:'h5','Jonas Jonaitis','861234567')='confirmed', 'Kitas klientas sėkmingai užsako atsilaisvinusį laiką');

\echo '--- 5. Rankinis patvirtinimas: priimti ir atmesti'
:AS_C1
select reservation_id as h6 from hold_reservation(:'rB', :'s19', 3) \gset
select t.err(format('select confirm_reservation(%L,%L,%L,null,%L)', :'h6','Jonas','861234567', jsonb_build_array(jsonb_build_object('item_id',:'i1','qty',1,'serve_at',:'s19'))), 'preorder_disabled', 'Restoranas be išankstinių užsakymų jų nepriima');
:AS_OB
select t.ok((select count(*) from reservations where id=:'h6')=0, 'Restoranas nemato dar nepatvirtinto kliento užrezervavimo');
:AS_C1
select t.ok(confirm_reservation(:'h6','Jonas Jonaitis','861234567','Prie lango')='pending', 'Rankinio patvirtinimo restorane rezervacija laukia');
:AS_OA
select t.ok((select count(*) from reservations where restaurant_id=:'rB')=0, 'Kito restorano darbuotojas nemato svetimų rezervacijų');
select t.err(format('select respond_reservation(%L,true)', :'h6'), 'forbidden', 'Kito restorano darbuotojas negali priimti svetimos rezervacijos');
:AS_OB
select t.ok((select contact_name from reservations where id=:'h6')='Jonas Jonaitis', 'Restoranas mato savo naują rezervaciją su kontaktais');
select respond_reservation(:'h6', true);
select t.ok((select status::text from reservations where id=:'h6')='confirmed', 'Restoranas priėmė rezervaciją');
:AS_C2
select reservation_id as h7 from hold_reservation(:'rB', :'s13', 2) \gset
select t.ok(confirm_reservation(:'h7','Ona Onaitė','861111111')='pending', 'Antra rezervacija laukia');
:AS_OB
select respond_reservation(:'h7', false);
:AS_C2
select t.ok((select status::text from reservations where id=:'h7')='declined', 'Klientas mato, kad restoranas atmetė rezervaciją');
select t.ok(exists(select 1 from available_slots(:'rB', :'d', 2) where slot = :'s13'), 'Atmesta rezervacija atlaisvina staliuką');

\echo '--- 6. Atšaukimas'
:AS_C2
select t.err(format('select cancel_reservation(%L)', :'h1'), 'forbidden', 'Klientas negali atšaukti svetimos rezervacijos');
select t.ok((select count(*) from reservations where id=:'h1')=0, 'Klientas nemato kito kliento rezervacijos');
select cancel_reservation(:'h3');
select t.ok((select status::text from reservations where id=:'h3')='cancelled', 'Klientas atšaukė savo rezervaciją');
:AS_C3
select reservation_id as h8 from hold_reservation(:'rA', :'s19', 2) \gset
select t.ok(:'h8' is not null, 'Atšauktas laikas vėl laisvas kitam klientui');
:AS_PG
insert into reservations (id, restaurant_id, table_id, customer_id, party_size, during, status, contact_name)
  select '40000000-0000-0000-0000-000000000001', :'rD', id, :'c1', 2, tstzrange(now() + interval '30 min', now() + interval '150 min'), 'confirmed', 'Jonas' from dining_tables where label='D1';
:AS_C1
select t.err('select cancel_reservation(''40000000-0000-0000-0000-000000000001'')', 'too_late', 'Klientas negali atšaukti likus mažiau laiko, nei leidžia restorano taisyklės');
:AS_OA
select cancel_reservation('40000000-0000-0000-0000-000000000001');
select t.ok((select status::text from reservations where id='40000000-0000-0000-0000-000000000001')='cancelled', 'Restoranas gali atšaukti bet kada');

\echo '--- 7. Darbo laiko keitimas ir uždarymai'
:AS_OA
update restaurant_hours set closes = '18:00' where restaurant_id = :'rA' and weekday = :dow;
select t.ok(not exists(select 1 from available_slots(:'rA', :'d', 2) where slot >= :'s17'), 'Restoranui sutrumpinus darbo laiką vėlesni laikai dingsta');
select t.ok(exists(select 1 from available_slots(:'rA', :'d', 2) where slot = :'s16'), 'Paskutinis laikas 16:00 (uždaro 18:00, vizitas 2 val.)');
insert into closures (restaurant_id, during, reason) values (:'rA', tstzrange((:'d'::date)::timestamp at time zone 'Europe/Vilnius', (:'d'::date + 1)::timestamp at time zone 'Europe/Vilnius'), 'Privati šventė');
select t.ok(not exists(select 1 from available_slots(:'rA', :'d', 2)), 'Uždarymo dieną laisvų laikų nėra');
delete from closures where restaurant_id = :'rA';
:AS_C1
update restaurant_hours set closes = '23:00' where restaurant_id = :'rA';
:AS_PG
select t.ok((select closes from restaurant_hours where restaurant_id=:'rA' and weekday=:dow)='18:00', 'Klientas negali keisti restorano darbo laiko');

\echo '--- 8. Neteisėta prieiga prie valdymo'
:AS_C1
select t.err(format('select partner_update_settings(%L, %L)', :'rA', '{"auto_confirm":false}'), 'forbidden', 'Klientas negali keisti restorano nustatymų');
select t.err(format('select admin_set_partner_status(%L,%L)', :'rA', 'suspended'), 'forbidden', 'Klientas negali naudotis administratoriaus funkcijomis');
select id as o1 from food_orders limit 1 \gset
select t.err(format('select set_order_status(%L,%L)', :'o1', 'ready'), 'forbidden', 'Klientas negali keisti virtuvės būsenos');
select t.err(format('insert into reservations (restaurant_id,table_id,customer_id,party_size,during,status) values (%L, %L, %L, 2, tstzrange(%L::timestamptz, %L::timestamptz + interval ''2 hours''), ''confirmed'')', :'rA', :'ta1', :'c1', :'s13', :'s13'), 'row-level security|permission denied', 'Klientas negali įrašyti rezervacijos tiesiogiai, apeidamas taisykles');
:AS_C2
select t.try(format('update reservations set status=''confirmed'' where id=%L', :'h7'));
:AS_PG
select t.ok((select status::text from reservations where id=:'h7')='declined', 'Klientas negali pats pakeisti atmestos rezervacijos į patvirtintą');
:AS_C1
select t.ok((select count(*) from dining_tables)=0 and (select count(*) from notifications)=0 and (select count(*) from audit_log)=0, 'Klientas nemato staliukų išdėstymo, pranešimų ir žurnalo');
select t.err(format('select find_table(%L, tstzrange(now(), now()+interval ''1 hour''), 2)', :'rA'), '%permission denied%', 'Vidinė staliuko paieška neprieinama');
:AS_OA
select set_order_status(:'o1', 'preparing');
select t.ok((select status::text from food_orders where id=:'o1')='preparing', 'Virtuvė pakeitė užsakymo būseną');

\echo '--- 9. Naujas partneris ir administratoriaus patvirtinimas'
:AS_NP
select register_partner(:'rE');
select t.err(format('select partner_update_settings(%L, %L)', :'rE', '{"reservations_enabled":true}'), 'not_approved', 'Nepatvirtintas restoranas negali įjungti rezervacijų');
:AS_C1
select t.err(format('select register_partner(%L)', :'rE'), 'already_claimed', 'To paties restorano negalima perimti antrą kartą');
:AS_ADM
select admin_set_partner_status(:'rE', 'approved');
:AS_NP
select partner_update_settings(:'rE', '{"reservations_enabled":true}');
:AS_ANON
select t.ok((select status::text from public_restaurants where id=:'rE')='reservations', 'Patvirtintas ir įjungęs rezervacijas restoranas pažymimas žemėlapyje');
select t.ok(not exists(select 1 from available_slots(:'rE', :'d', 2)), 'Be staliukų ir darbo laiko laisvų laikų nėra (niekas neišgalvojama)');
:AS_ADM
select admin_set_partner_status(:'rE', 'suspended');
:AS_ANON
select t.ok((select status::text from public_restaurants where id=:'rE')='listed', 'Sustabdytas restoranas vėl tik sąraše, rezervacijos išjungtos');
:AS_NP
select t.err('select register_new_restaurant(''Rygos kavinė'',''Brīvības iela 1'',56.95,24.11)', 'outside_lithuania', 'Naujas restoranas turi būti Lietuvoje (Kaunas ir kiti miestai leidžiami)');

\echo '--- 10. Pranešimai ir žurnalas'
:AS_PG
select t.ok((select count(*) from notifications where kind='reservation_new' and to_email='owner.a@test.lt')>=1, 'Restoranui paruoštas el. laiškas apie naują rezervaciją');
select t.ok((select count(*) from notifications where to_email is null)=0, 'Klientui be el. pašto laiškas nekuriamas');
select t.ok((select count(*) from audit_log where action like 'reservation.%')>=8, 'Visi rezervacijų veiksmai įrašyti į žurnalą');

\echo '--- 11. Restorano prisijungimas ir administratoriaus įrankiai (0004)'
:AS_PG
insert into auth.users(id,email,is_anonymous) values ('00000000-0000-0000-0000-0000000000f1',null,true),('00000000-0000-0000-0000-0000000000f2','savininkas2@test.lt',false);
reset role; do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',false); end $$; set role authenticated;
select t.err('select claim_osm_restaurant(''n555'',''Kavinė Ąžuolas'',''Gatvė 1'',54.69,25.27)', 'login_required', 'Anoniminis klientas negali registruoti restorano');
reset role; do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f2',false); end $$; set role authenticated;
select t.err('select claim_osm_restaurant(''x1'',''Kavinė'',''Gatvė 1'',54.69,25.27)', 'invalid_osm_id', 'Neteisingas OpenStreetMap ID atmetamas');
select claim_osm_restaurant('n555','Kavinė Ąžuolas','Gatvė 1',54.69,25.27) as rn \gset
select t.ok((select status from restaurant_partners where restaurant_id=:'rn')='pending', 'Žemėlapio restorano registracija laukia administratoriaus patvirtinimo');
select t.err(format('select register_partner(%L)', :'rA'), 'not_found', 'Bandomojo restorano negalima užregistruoti kaip tikro');
select t.err('select admin_stats()', 'forbidden', 'Restorano savininkas nemato platformos suvestinės');
:AS_C3
select t.err('select claim_osm_restaurant(''n555'',''Kavinė Ąžuolas'',''Gatvė 1'',54.69,25.27)', 'already_claimed', 'To paties žemėlapio restorano negalima užregistruoti antrą kartą');
:AS_ADM
select t.ok((select owner_email from admin_partner_requests() where restaurant_id=:'rn')='savininkas2@test.lt', 'Administratorius mato registracijos užklausą su savininko el. paštu');
select t.ok((admin_stats()->>'registered_users')::int >= 7 and (admin_stats()->>'guest_customers')::int = 1, 'Administratoriaus suvestinė skaičiuoja registruotus ir anoniminius vartotojus');
:AS_PG
select t.ok((select count(*) from notifications where kind='partner_request' and to_email='admin@test.lt')>=1, 'Administratoriui paruoštas laiškas apie naują registraciją');
:AS_OA
select set_hours(:'rA', '[{"weekday":1,"opens":"10:00","closes":"20:00"},{"weekday":2,"opens":"10:00","closes":"20:00"}]');
select t.ok((select count(*) from restaurant_hours where restaurant_id=:'rA')=2, 'Darbo laikas išsaugomas vienu veiksmu');
select t.err(format('select set_hours(%L, %L)', :'rA', '[{"weekday":1,"opens":"20:00","closes":"10:00"}]'), 'invalid_hours', 'Neteisingas darbo laikas atmetamas, senasis lieka');
select t.ok((select count(*) from restaurant_hours where restaurant_id=:'rA')=2, 'Po klaidos darbo laikas nepasikeitė');
:AS_OB
select t.err(format('select set_hours(%L, %L)', :'rA', '[]'), 'forbidden', 'Kito restorano darbuotojas negali keisti darbo laiko');

\echo '--- 12. Meniu importas ir patiekalų nuotraukos (0005)'
:AS_OA
select t.ok(import_menu(:'rA', '[{"name":"Cepelinai","price_cents":1250,"course":"main","description":"Su spirgučiais","allergens":["pienas"]},{"name":"Gira","price_cents":300,"course":"drink"}]')=2, 'Restoranas importavo 2 patiekalus vienu veiksmu');
select t.ok((select allergens::text from menu_items where name='Cepelinai')='{pienas}', 'Importuoti ir alergenai');
select t.err(format('select import_menu(%L, %L)', :'rA', '[{"name":"Kava","price_cents":250,"course":"drink"},{"name":"X","price_cents":100,"course":"main"}]'), 'invalid_import', 'Jei bent viena eilutė bloga, neimportuojama nieko');
select t.ok((select count(*) from menu_items where name='Kava')=0, 'Po klaidos meniu nepasikeitė');
select t.err(format('select import_menu(%L, %L)', :'rA', '[{"name":"Kava","price_cents":-5,"course":"drink"}]'), 'invalid_import', 'Neigiama kaina atmetama');
:AS_OB
select t.err(format('select import_menu(%L, %L)', :'rA', '[{"name":"Kava","price_cents":250,"course":"drink"}]'), 'forbidden', 'Kito restorano darbuotojas negali importuoti meniu');
:AS_OA
insert into storage.objects (bucket_id, name) values ('menu-photos', :'rA' || '/cepelinai.jpg');
select t.ok((select count(*) from storage.objects where name = :'rA' || '/cepelinai.jpg')=1, 'Restorano darbuotojas įkėlė nuotrauką į savo aplanką');
:AS_OB
select t.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'menu-photos', :'rA' || '/svetima.jpg'), '%row-level security%', 'Kito restorano darbuotojas negali įkelti nuotraukos į svetimą aplanką');
select t.try(format('delete from storage.objects where name = %L', :'rA' || '/cepelinai.jpg'));
:AS_C1
select t.err(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'menu-photos', :'rA' || '/klientas.jpg'), '%row-level security%', 'Klientas negali įkelti nuotraukų');
:AS_PG
select t.ok((select count(*) from storage.objects where name = :'rA' || '/cepelinai.jpg')=1, 'Kito restorano darbuotojas negalėjo ištrinti svetimos nuotraukos');

\echo '--- 13. Asmens duomenų ištrynimas (BDAR)'
:AS_PG
select count(*) as c2_before from reservations where customer_id = :'c2' \gset
:AS_C2
select reservation_id as h9 from hold_reservation(:'rA', :'s15', 2) \gset
select confirm_reservation(:'h9','Ona Onaitė','861111111','Alergija riešutams');
select t.ok(forget_me() >= 1, 'Klientas ištrynė savo duomenis');
:AS_PG
select t.ok((select status::text from reservations where id=:'h9')='cancelled', 'Būsima kliento rezervacija atšaukta');
select t.ok((select count(*) from reservations where contact_phone='861111111' or contact_name='Ona Onaitė')=0, 'Kliento vardas, telefonas ir alergijų pastaba pašalinti visur');
select t.ok((select count(*) from auth.users where id=:'c2')=0 and (select count(*) from customers where id=:'c2')=0, 'Kliento paskyra ištrinta');
select t.ok((select count(*) from notifications where subject like 'Rezervacija atšaukta%' and body like 'Klientas ištrynė%')>=1, 'Restoranui paruoštas pranešimas apie atšaukimą');
update reservations set during = tstzrange(now() - interval '400 days', now() - interval '399 days 22 hours'), contact_name='Senas Klientas' where id = :'h2';
:AS_C1
select t.err('select anonymize_old_reservations(365)', 'forbidden', 'Klientas negali vykdyti duomenų valymo');
:AS_ADM
select t.ok(anonymize_old_reservations(365) >= 1, 'Administratorius pašalino kontaktus iš senesnių nei 12 mėn. rezervacijų');
:AS_PG
select t.ok((select contact_name from reservations where id=:'h2') is null, 'Senos rezervacijos kontaktai pašalinti');
select t.ok((select count(*) from reservations where id=:'h1' and contact_name is not null)=1, 'Naujesnės rezervacijos nepaliestos');
\echo '--- 14. Rezervacijų užklausos restoranams, kurie nėra partneriai'
:AS_PG
select (now() + interval '2 days') as w2, (now() + interval '90 minutes') as wsoon, (now() + interval '70 days') as wfar \gset
:AS_ANON
select t.ok(booking_requests_enabled(), 'Svetainė gali patikrinti, ar užklausos įjungtos');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'w2', 'Jonas', '+37061234567'), 'permission denied|not_authenticated', 'Neprisijungęs negali pateikti užklausos');
:AS_C1
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'wsoon', 'Jonas', '+37061234567'), 'too_soon', 'Užklausa likus mažiau nei 2 val. atmetama');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'wfar', 'Jonas', '+37061234567'), 'too_far', 'Užklausa daugiau nei 60 d. į priekį atmetama');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'w2', 'Jonas', '12345'), 'invalid_phone', 'Neteisingas telefonas atmetamas');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,25,%L,%L)', 'n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'w2', 'Jonas', '+37061234567'), 'invalid_party', 'Daugiau nei 20 svečių atmetama');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'x111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', :'w2', 'Jonas', '+37061234567'), 'invalid_place', 'Neteisingas vietos id atmetamas');
select request_booking('n111', 'Kavinė A', 'Pilies g. 1', 'Vilnius', '+37052000000', null, null, :'w2', 2, 'Jonas Jonaitis', '+370 612 34567', 'Prie lango') as q1 \gset
select t.ok((select status from booking_requests where id = :'q1') = 'requested', 'Klientas pateikė užklausą, būsena „laukia“');
select t.ok((select contact_phone from booking_requests where id = :'q1') = '+37061234567', 'Telefonas išsaugotas be tarpų');
select request_booking('w222', 'Restoranas B', null, 'Kaunas', null, 'info@b.lt', null, :'w2', 4, 'Jonas', '861234567') as q2 \gset
select request_booking('r333', 'Restoranas C', null, 'Klaipėda', null, null, null, :'w2', 3, 'Jonas', '861234567') as q3 \gset
select t.ok((select count(*) from booking_requests where id = :'q3' and place_phone is null and place_email is null and place_web is null) = 1, 'Užklausa priimama ir be restorano kontaktų (juos suranda administratorius)');
select t.err(format('select request_booking(%L,%L,%L,%L,%L,null,null,%L,2,%L,%L)', 'n444', 'Kavinė D', 'Pilies g. 4', 'Vilnius', '+37052000000', :'w2', 'Jonas', '+37061234567'), 'too_many_requests', 'Daugiau nei 3 neatsakytos užklausos neleidžiamos');
select t.err(format('update booking_requests set status = %L where id = %L', 'confirmed', :'q1'), '%permission denied%', 'Klientas negali pats pakeisti užklausos būsenos');
select t.err(format('select admin_set_booking_request(%L, %L, null)', :'q1', 'confirmed'), 'forbidden', 'Klientas negali patvirtinti užklausos');
:AS_C3
select t.none(format('select 1 from booking_requests where id = %L', :'q1'), 'Kitas klientas nemato svetimų užklausų');
select t.err(format('select cancel_booking_request(%L)', :'q1'), 'not_found', 'Kitas klientas negali atšaukti svetimos užklausos');
:AS_OA
select t.none('select 1 from booking_requests', 'Restorano darbuotojas nemato užklausų kitiems restoranams');
:AS_ADM
select t.ok((select count(*) from booking_requests where id in (:'q1', :'q2', :'q3')) = 3, 'Administratorius mato užklausas');
select admin_set_booking_request(:'q1', 'confirmed', 'Patvirtino 19:30, staliukas prie lango');
select admin_set_booking_request(:'q2', 'declined', 'Tą dieną uždaryta');
select t.err(format('select admin_set_booking_request(%L, %L, null)', :'q2', 'confirmed'), 'not_found', 'Atmestos užklausos vėl patvirtinti negalima');
:AS_C1
select t.ok((select status || '|' || admin_note from booking_requests where id = :'q1') = 'confirmed|Patvirtino 19:30, staliukas prie lango', 'Klientas mato patvirtinimą ir pastabą');
select t.ok((select status from booking_requests where id = :'q2') = 'declined', 'Klientas mato, kad restoranas negali priimti');
select cancel_booking_request(:'q1');
select t.err(format('select cancel_booking_request(%L)', :'q1'), 'not_cancellable', 'Atšauktos užklausos dar kartą atšaukti negalima');
:AS_PG
select t.ok((select count(*) from notifications where kind = 'booking_request' and subject like 'Svečias atšaukė%') >= 1, 'Administratoriui paruoštas pranešimas apie atšauktą patvirtintą rezervaciją');
select t.ok((select count(*) from audit_log where action like 'booking_request.%') >= 5, 'Užklausų veiksmai įrašyti į audito žurnalą');
:AS_ADM
select admin_set_booking_request(:'q1', 'informed', null);
:AS_PG
select t.ok((select informed from booking_requests where id = :'q1'), 'Pažymėta, kad restoranui pranešta apie atšaukimą');
:AS_PG
insert into auth.users(id,email,is_anonymous) values ('00000000-0000-0000-0000-0000000000c4',null,true);
reset role; do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c4',false); end $$; set role authenticated;
select request_booking('n555', 'Kavinė E', null, 'Vilnius', '+37052000001', null, null, :'w2', 2, 'Petras Petraitis', '+37069999999', 'Vaikiška kėdutė') as q5 \gset
select t.ok(forget_me() >= 1, 'Klientas su užklausa ištrynė savo duomenis');
:AS_PG
select t.ok((select status = 'cancelled' and contact_name is null and contact_phone is null and note is null and user_id is null from booking_requests where id = :'q5'), 'Ištrynus duomenis užklausa atšaukta ir be kontaktų');
update booking_requests set want_at = now() - interval '400 days' where id = :'q3';
:AS_ADM
select t.ok(anonymize_old_reservations(365) >= 1, 'Senų užklausų kontaktai pašalinami kartu su rezervacijomis');
:AS_PG
select t.ok((select contact_name from booking_requests where id = :'q3') is null, 'Senos užklausos kontaktai pašalinti');
\echo 'VISI TESTAI PRAĖJO'
