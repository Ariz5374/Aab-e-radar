-- ============================================================================
-- Paani Alert (Karachi) — Complete Supabase Schema, Security, Storage & Seed
-- Paste this entire file into Supabase SQL Editor and click "Run".
--
-- IMPORTANT: Before running, replace CHANGE_ME_PIN below with your own
-- crew PIN (4–12 digits/chars). It is hashed immediately with bcrypt and
-- never stored in plaintext or exposed to frontend code.
-- ============================================================================

-- 1. Extensions
create extension if not exists pgcrypto with schema extensions;

-- 2. Tables
create table if not exists public.app_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Seed placeholder crew PIN hash (change CHANGE_ME_PIN before running)
insert into public.app_config (key, value)
values ('crew_pin_hash', extensions.crypt('CHANGE_ME_PIN', extensions.gen_salt('bf', 10)))
on conflict (key) do nothing;

-- To rotate your crew PIN later, run:
-- update public.app_config
-- set value = extensions.crypt('YOUR_NEW_PIN', extensions.gen_salt('bf', 10)),
--     updated_at = now()
-- where key = 'crew_pin_hash';

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('leak', 'flooded_street', 'sewage_overflow', 'no_water')),
  description text not null check (char_length(trim(description)) between 3 and 400),
  latitude double precision not null check (latitude between 24.65 and 25.25),
  longitude double precision not null check (longitude between 66.65 and 67.55),
  photo_url text check (
    photo_url is null
    or (photo_url ~ '^https?://' and char_length(photo_url) <= 1000)
  ),
  status text not null default 'new' check (status in ('new', 'in_progress', 'fixed')),
  urgency text check (
    urgency is null
    or urgency in ('pending', 'low', 'medium', 'high', 'critical')
  ),
  ai_reason text check (ai_reason is null or char_length(ai_reason) <= 300),
  ai_shows_water boolean,
  confirmations integer not null default 0 check (confirmations >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_photo_required check (
    is_demo = true
    or type not in ('leak', 'flooded_street')
    or photo_url is not null
  )
);

create index if not exists idx_reports_status_created
  on public.reports (status, created_at desc);

create table if not exists public.tanker_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  phone text not null check (char_length(trim(phone)) between 7 and 20),
  town text not null check (
    town in (
      'Clifton',
      'DHA',
      'Saddar',
      'PECHS',
      'Bahadurabad',
      'Gulshan-e-Iqbal',
      'Gulistan-e-Jauhar',
      'North Nazimabad',
      'Nazimabad',
      'Federal B Area',
      'Malir',
      'Korangi',
      'Landhi',
      'Lyari',
      'Orangi Town',
      'SITE',
      'Surjani Town',
      'Scheme 33'
    )
  ),
  size_gal integer not null check (size_gal in (1000, 2000, 4000)),
  status text not null default 'waiting' check (status in ('waiting', 'delivered')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);

create index if not exists idx_tanker_queue
  on public.tanker_requests (town, status, created_at asc, id asc);

-- 3. Row Level Security & Least-Privilege Grants
alter table public.app_config enable row level security;
revoke all on table public.app_config from public, anon, authenticated;

alter table public.reports enable row level security;
revoke all on table public.reports from public, anon, authenticated;
grant select, insert on table public.reports to anon, authenticated;
grant select, update on table public.reports to service_role;

drop policy if exists "reports_public_read" on public.reports;
create policy "reports_public_read"
  on public.reports
  for select
  to anon, authenticated
  using (true);

drop policy if exists "reports_anon_insert" on public.reports;
create policy "reports_anon_insert"
  on public.reports
  for insert
  to anon, authenticated
  with check (
    status = 'new'
    and (urgency is null or urgency = 'pending')
    and ai_reason is null
    and ai_shows_water is null
    and confirmations = 0
    and is_demo = false
  );

-- Tanker requests: NO direct public read, insert, update, or delete
alter table public.tanker_requests enable row level security;
revoke all on table public.tanker_requests from public, anon, authenticated;

-- 4. Realtime Publication (idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'reports'
  ) then
    alter publication supabase_realtime add table public.reports;
  end if;
end
$$;

-- 5. Storage Bucket & Policies (report-photos)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos',
  'report-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "report_photos_public_read" on storage.objects;
create policy "report_photos_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'report-photos');

drop policy if exists "report_photos_anon_insert" on storage.objects;
create policy "report_photos_anon_insert"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'report-photos'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

-- 6. SECURITY DEFINER Functions (fixed search_path)

-- Internal helper: raises if crew PIN is invalid
create or replace function public._assert_crew_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  select value into v_hash
  from public.app_config
  where key = 'crew_pin_hash';

  if v_hash is null or p_pin is null or p_pin = '' then
    perform pg_sleep(0.3);
    raise exception 'Invalid crew PIN' using errcode = '42501';
  end if;

  if extensions.crypt(p_pin, v_hash) <> v_hash then
    perform pg_sleep(0.3);
    raise exception 'Invalid crew PIN' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public._assert_crew_pin(text) from public, anon, authenticated;

-- Public: verify crew PIN (returns boolean)
create or replace function public.crew_verify_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
begin
  select value into v_hash
  from public.app_config
  where key = 'crew_pin_hash';

  if v_hash is null or p_pin is null or p_pin = '' then
    perform pg_sleep(0.3);
    return false;
  end if;

  if extensions.crypt(p_pin, v_hash) = v_hash then
    return true;
  end if;

  perform pg_sleep(0.3);
  return false;
end;
$$;

-- Public: create a water tanker request (returns ticket + initial queue position)
create or replace function public.create_tanker_request(
  p_name text,
  p_phone text,
  p_town text,
  p_size_gal integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.tanker_requests;
  v_pos integer;
  v_total integer;
begin
  insert into public.tanker_requests (name, phone, town, size_gal, status, is_demo)
  values (trim(p_name), trim(p_phone), trim(p_town), p_size_gal, 'waiting', false)
  returning * into v_row;

  select count(*)::integer into v_pos
  from public.tanker_requests t
  where t.town = v_row.town
    and t.status = 'waiting'
    and (t.created_at, t.id) <= (v_row.created_at, v_row.id);

  select count(*)::integer into v_total
  from public.tanker_requests t
  where t.town = v_row.town
    and t.status = 'waiting';

  return jsonb_build_object(
    'found', true,
    'ticket_id', v_row.id,
    'town', v_row.town,
    'size_gal', v_row.size_gal,
    'status', v_row.status,
    'position', v_pos,
    'total_waiting', v_total,
    'created_at', v_row.created_at,
    'is_demo', v_row.is_demo
  );
end;
$$;

-- Public: check queue position by ticket ID (no name/phone exposed)
create or replace function public.get_tanker_position(p_ticket_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.tanker_requests;
  v_pos integer := 0;
  v_total integer := 0;
begin
  select * into v_row
  from public.tanker_requests
  where id = p_ticket_id;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select count(*)::integer into v_total
  from public.tanker_requests t
  where t.town = v_row.town
    and t.status = 'waiting';

  if v_row.status = 'waiting' then
    select count(*)::integer into v_pos
    from public.tanker_requests t
    where t.town = v_row.town
      and t.status = 'waiting'
      and (t.created_at, t.id) <= (v_row.created_at, v_row.id);
  end if;

  return jsonb_build_object(
    'found', true,
    'ticket_id', v_row.id,
    'town', v_row.town,
    'size_gal', v_row.size_gal,
    'status', v_row.status,
    'position', v_pos,
    'total_waiting', v_total,
    'created_at', v_row.created_at,
    'delivered_at', v_row.delivered_at,
    'is_demo', v_row.is_demo
  );
end;
$$;

-- Crew (PIN required): update report status
create or replace function public.crew_update_report_status(
  p_pin text,
  p_report_id uuid,
  p_status text
)
returns public.reports
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.reports;
begin
  perform public._assert_crew_pin(p_pin);

  if p_status not in ('new', 'in_progress', 'fixed') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  update public.reports
  set status = p_status,
      updated_at = now()
  where id = p_report_id
  returning * into v_row;

  if not found then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

-- Crew (PIN required): list waiting tanker queue (optionally filtered by town)
create or replace function public.crew_list_tanker_queue(
  p_pin text,
  p_town text default null
)
returns table (
  ticket_id uuid,
  name text,
  phone text,
  town text,
  size_gal integer,
  queue_position bigint,
  created_at timestamptz,
  is_demo boolean
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public._assert_crew_pin(p_pin);

  return query
  select
    t.id as ticket_id,
    t.name,
    t.phone,
    t.town,
    t.size_gal,
    row_number() over (partition by t.town order by t.created_at asc, t.id asc) as queue_position,
    t.created_at,
    t.is_demo
  from public.tanker_requests t
  where t.status = 'waiting'
    and (p_town is null or p_town = '' or t.town = p_town)
  order by t.town asc, t.created_at asc, t.id asc;
end;
$$;

-- Crew (PIN required): mark oldest waiting tanker in a town as delivered
create or replace function public.crew_deliver_next_tanker(
  p_pin text,
  p_town text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.tanker_requests;
  v_remaining integer;
begin
  perform public._assert_crew_pin(p_pin);

  select * into v_row
  from public.tanker_requests
  where town = trim(p_town)
    and status = 'waiting'
  order by created_at asc, id asc
  limit 1
  for update skip locked;

  if not found then
    return jsonb_build_object(
      'delivered', false,
      'town', trim(p_town),
      'remaining_waiting', 0
    );
  end if;

  update public.tanker_requests
  set status = 'delivered',
      delivered_at = now()
  where id = v_row.id;

  select count(*)::integer into v_remaining
  from public.tanker_requests
  where town = v_row.town
    and status = 'waiting';

  return jsonb_build_object(
    'delivered', true,
    'ticket_id', v_row.id,
    'town', v_row.town,
    'size_gal', v_row.size_gal,
    'remaining_waiting', v_remaining
  );
end;
$$;

-- Public (P2): increment "I see this too" confirmations atomically
create or replace function public.confirm_report(p_report_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  update public.reports
  set confirmations = confirmations + 1
  where id = p_report_id
  returning confirmations into v_count;

  if not found then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;

  return v_count;
end;
$$;

grant execute on function public.crew_verify_pin(text) to anon, authenticated;
grant execute on function public.create_tanker_request(text, text, text, integer) to anon, authenticated;
grant execute on function public.get_tanker_position(uuid) to anon, authenticated;
grant execute on function public.crew_update_report_status(text, uuid, text) to anon, authenticated;
grant execute on function public.crew_list_tanker_queue(text, text) to anon, authenticated;
grant execute on function public.crew_deliver_next_tanker(text, text) to anon, authenticated;
grant execute on function public.confirm_report(uuid) to anon, authenticated;

-- 7. Seed Data (labeled is_demo = true; idempotent on re-run)
insert into public.reports (
  id, type, description, latitude, longitude, photo_url, status, urgency, ai_reason, ai_shows_water, confirmations, is_demo, created_at
) values
  (
    '11111111-1111-4111-8111-111111111101',
    'flooded_street',
    'Knee-deep standing water near Seaview junction blocking left lane after overnight main burst.',
    24.8138, 67.0299, null, 'new', 'critical',
    'Deep flooding blocks a major coastal road and creates vehicle stalling risk.', true, 7, true,
    now() - interval '25 minutes'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'leak',
    'Steady clean-water leak spraying from roadside pipe joint outside Empress Market gate.',
    24.8615, 67.0255, null, 'in_progress', 'high',
    'Active pressurized pipe leak is wasting water and pooling near pedestrian traffic.', true, 4, true,
    now() - interval '2 hours'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'flooded_street',
    'Service lane flooded under pedestrian bridge along University Road near Block 7.',
    24.9207, 67.0942, null, 'new', 'high',
    'Submerged service lane restricts traffic and poses drainage backup risk.', true, 5, true,
    now() - interval '50 minutes'
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'no_water',
    'No line supply across Block H lanes for the last 3 days; residents relying on tankers.',
    24.9372, 67.0424, null, 'in_progress', 'medium',
    'Multi-day supply outage affecting household access across the block.', false, 9, true,
    now() - interval '5 hours'
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'sewage_overflow',
    'Overflowing gutter line flooding corner intersection behind Tariq Road shops.',
    24.8719, 67.0645, null, 'new', 'high',
    'Sewage runoff onto a busy commercial street poses a public health hazard.', true, 3, true,
    now() - interval '1 hour 15 minutes'
  ),
  (
    '11111111-1111-4111-8111-111111111106',
    'leak',
    'Valve seepage along 26th Street median; repair crew tightened gasket and dried lane.',
    24.8035, 67.0581, null, 'fixed', 'medium',
    'Minor valve leak contained with minimal surface pooling.', true, 2, true,
    now() - interval '1 day'
  ),
  (
    '11111111-1111-4111-8111-111111111107',
    'sewage_overflow',
    'Blocked stormwater drain overflowing onto Korangi Crossing approach road.',
    24.8415, 67.1292, null, 'in_progress', 'critical',
    'Severe drain overflow covers commuter roadway and restricts safe crossing.', true, 6, true,
    now() - interval '3 hours 10 minutes'
  ),
  (
    '11111111-1111-4111-8111-111111111108',
    'no_water',
    'Low pressure reported near Char Minar Chowrangi; valve restored overnight.',
    24.8825, 67.0694, null, 'fixed', 'low',
    'Localized pressure drop scheduled and restored without surface flooding.', false, 1, true,
    now() - interval '2 days'
  )
on conflict (id) do nothing;

insert into public.tanker_requests (
  id, name, phone, town, size_gal, status, is_demo, created_at
) values
  (
    '22222222-2222-4222-8222-222222222201',
    'Demo Resident A', '0300-0000101', 'Gulshan-e-Iqbal', 2000, 'waiting', true,
    now() - interval '45 minutes'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'Demo Resident B', '0300-0000102', 'Gulshan-e-Iqbal', 1000, 'waiting', true,
    now() - interval '25 minutes'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'Demo Resident C', '0300-0000103', 'Clifton', 4000, 'waiting', true,
    now() - interval '15 minutes'
  )
on conflict (id) do nothing;
