-- STALAS 0006: restoranai visoje Lietuvoje, ne tik Vilniuje.
-- Paleiskite Supabase SQL Editor po 0005. Galima paleisti kelis kartus.

create or replace function claim_osm_restaurant(p_osm_id text, p_name text, p_address text, p_lat float8, p_lon float8, p_category text default 'restaurant') returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_registered() then raise exception 'login_required'; end if;
  if coalesce(p_osm_id, '') !~ '^[nwr][0-9]+$' then raise exception 'invalid_osm_id'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if p_lat not between 53.85 and 56.50 or p_lon not between 20.90 and 26.90 then raise exception 'outside_lithuania'; end if;
  insert into restaurants (source, source_id, name, category, address, location, status)
    values ('osm', p_osm_id, left(trim(p_name), 200), coalesce(nullif(p_category, ''), 'restaurant'), left(p_address, 300), st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography, 'listed')
    on conflict (source, source_id) do nothing;
  select id into rid from restaurants where source = 'osm' and source_id = p_osm_id;
  perform register_partner(rid);
  return rid;
end $$;

create or replace function register_new_restaurant(p_name text, p_address text, p_lat float8, p_lon float8, p_category text default 'restaurant') returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_registered() then raise exception 'login_required'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if p_lat not between 53.85 and 56.50 or p_lon not between 20.90 and 26.90 then raise exception 'outside_lithuania'; end if;
  insert into restaurants (source, source_id, name, category, address, location, status)
    values ('partner', gen_random_uuid()::text, trim(p_name), p_category, p_address, st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography, 'listed') returning id into rid;
  perform register_partner(rid);
  return rid;
end $$;

revoke execute on function claim_osm_restaurant(text,text,text,float8,float8,text), register_new_restaurant(text,text,float8,float8,text) from public, anon;
grant execute on function claim_osm_restaurant(text,text,text,float8,float8,text), register_new_restaurant(text,text,float8,float8,text) to authenticated;
