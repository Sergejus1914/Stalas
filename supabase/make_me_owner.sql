-- Padaro JUS (vienintelį užsiregistravusį vartotoją) administratoriumi ir bandomojo restorano savininku.
-- Pirmiausia susikurkite paskyrą svetainės skiltyje „Restoranui“ ir patvirtinkite el. paštą.
-- Paleiskite Supabase SQL Editor. Galima paleisti kelis kartus.
do $$
declare u uuid; n int;
begin
  select count(*) into n from auth.users where not coalesce(is_anonymous, false);
  if n = 0 then raise exception 'Registruotų vartotojų nėra. Pirmiausia susikurkite paskyrą svetainės skiltyje „Restoranui“.'; end if;
  if n > 1 then raise exception 'Rasti % registruoti vartotojai. Parašykite Claude, kad paruoštų failą su jūsų el. paštu.', n; end if;
  select id into u from auth.users where not coalesce(is_anonymous, false);
  insert into admin_users (user_id, role) values (u, 'owner') on conflict (user_id) do nothing;
  insert into restaurant_members (restaurant_id, user_id, role) select id, u, 'owner' from restaurants where is_test on conflict do nothing;
  update restaurant_partners set owner_id = u where restaurant_id in (select id from restaurants where is_test) and owner_id is null;
end $$;

select u.email,
       exists (select 1 from admin_users a where a.user_id = u.id) as administratorius,
       (select count(*) from restaurant_members m where m.user_id = u.id) as restoranu
from auth.users u where not coalesce(u.is_anonymous, false);
