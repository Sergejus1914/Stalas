-- STALAS schema. Run in the Supabase SQL editor or via `supabase db push`.
create extension if not exists postgis; create extension if not exists btree_gist;

create type listing_status as enum ('listed','partner','reservations');
create type reservation_status as enum ('pending','confirmed','declined','cancelled','completed','no_show');
create type order_status as enum ('received','preparing','ready','served','cancelled');
create type payment_status as enum ('requires_payment','paid','refunded','failed');
create type admin_role as enum ('owner','admin','support');

-- REAL restaurant data only. Demo data lives in schema "demo" and is never exposed through the API.
create table restaurants (
  id uuid primary key default gen_random_uuid(),
  source text not null, source_id text not null,
  name text not null, category text not null, cuisine text[] not null default '{}',
  address text, phone text, website text, opening_hours text,
  location geography(Point,4326) not null,
  status listing_status not null default 'listed',
  active boolean not null default true, verified_at timestamptz,
  source_updated_at timestamptz, last_seen_at timestamptz, imported_at timestamptz default now(),
  unique (source, source_id)
);
create index restaurants_loc on restaurants using gist (location);
create index restaurants_name on restaurants (lower(name));

create table restaurant_hours (restaurant_id uuid references restaurants on delete cascade, weekday smallint check (weekday between 0 and 6), opens time, closes time, primary key (restaurant_id, weekday, opens));
create table restaurant_partners (restaurant_id uuid primary key references restaurants on delete cascade, owner_id uuid references auth.users, approved_at timestamptz,
  manual_confirmation boolean default false, preorder_enabled boolean default false, commission_pct numeric(4,2) default 10);
create table restaurant_photos (id uuid primary key default gen_random_uuid(), restaurant_id uuid references restaurants on delete cascade, url text not null, license text not null, attribution text);
create table menus (id uuid primary key default gen_random_uuid(), restaurant_id uuid references restaurants on delete cascade, name text not null);
create table menu_items (id uuid primary key default gen_random_uuid(), menu_id uuid references menus on delete cascade, name text not null, description text, price_cents int not null check (price_cents >= 0), course text, allergens text[] default '{}', available boolean default true);
create table customers (id uuid primary key references auth.users on delete cascade, full_name text, phone text, locale text default 'lt', created_at timestamptz default now());
create table dining_tables (id uuid primary key default gen_random_uuid(), restaurant_id uuid references restaurants on delete cascade, label text, seats int not null check (seats > 0), area text);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants, table_id uuid not null references dining_tables, customer_id uuid references customers,
  party_size int not null check (party_size > 0), during tstzrange not null, status reservation_status not null default 'pending',
  contact_name text, contact_phone text, note text, created_at timestamptz default now(),
  -- the database itself refuses overlapping bookings of one table, even under concurrent requests
  constraint no_double_booking exclude using gist (table_id with =, during with &&) where (status in ('pending','confirmed'))
);
create table food_orders (id uuid primary key default gen_random_uuid(), reservation_id uuid references reservations on delete cascade, status order_status default 'received', note text, created_at timestamptz default now());
create table order_items (order_id uuid references food_orders on delete cascade, menu_item_id uuid references menu_items, qty int not null check (qty > 0), serve_at timestamptz, primary key (order_id, menu_item_id));
create table payments (id uuid primary key default gen_random_uuid(), order_id uuid references food_orders, provider text not null, provider_ref text, amount_cents int not null, currency text default 'EUR', status payment_status default 'requires_payment', created_at timestamptz default now()); -- never store card data
create table reviews (id uuid primary key default gen_random_uuid(), restaurant_id uuid references restaurants on delete cascade, customer_id uuid references customers, reservation_id uuid references reservations, rating smallint check (rating between 1 and 5), body text, created_at timestamptz default now());
create table admin_users (user_id uuid primary key references auth.users on delete cascade, role admin_role not null default 'admin');
create table import_runs (id uuid primary key default gen_random_uuid(), source text, started_at timestamptz default now(), finished_at timestamptz, fetched int, imported int, duplicates int, rejected int, error text);
create table api_errors (id bigserial primary key, at timestamptz default now(), source text, message text);

create function is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from admin_users where user_id = auth.uid()) $$;

-- Row level security: deny by default, open only what is needed.
do $$ declare t text; begin foreach t in array array['restaurants','restaurant_hours','restaurant_partners','restaurant_photos','menus','menu_items','customers','dining_tables','reservations','food_orders','order_items','payments','reviews','admin_users','import_runs','api_errors'] loop execute format('alter table %I enable row level security', t); end loop; end $$;
create policy public_read on restaurants for select using (active or is_admin());
create policy admin_all on restaurants for all using (is_admin());
create policy own_profile on customers for all using (id = auth.uid());
create policy own_reservations on reservations for select using (customer_id = auth.uid() or is_admin());
create policy read_hours on restaurant_hours for select using (true);
create policy read_menus on menus for select using (true);
create policy read_items on menu_items for select using (available);
create policy read_photos on restaurant_photos for select using (true);
create policy admin_logs on import_runs for select using (is_admin());
create policy admin_errs on api_errors for select using (is_admin());
-- TODO (planned): partner-owner policies, booking/payment functions, review policies.

create view public_restaurants with (security_invoker = true) as
  select id, name, category, cuisine, address, phone, website, opening_hours, st_y(location::geometry) as lat, st_x(location::geometry) as lon, status, source, source_updated_at
  from restaurants where active;

create function restaurants_in_bbox(w float8, s float8, e float8, n float8, q text default null, lim int default 3000)
returns setof public_restaurants language sql stable security invoker as $$
  select p.* from public_restaurants p join restaurants r on r.id = p.id
  where st_intersects(r.location, st_makeenvelope(w, s, e, n, 4326)::geography)
    and (q is null or p.name ilike '%'||q||'%' or p.address ilike '%'||q||'%' or exists (select 1 from unnest(p.cuisine) c where c ilike '%'||q||'%'))
  limit least(lim, 5000) $$;

-- Demo environment: separate schema, never joined to real data, not exposed by the API.
create schema if not exists demo;
create table demo.restaurants (like public.restaurants including defaults);
