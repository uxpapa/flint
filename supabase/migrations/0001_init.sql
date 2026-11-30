-- ════════════════════════════════════════════════════════════════════════════
-- Football pitch booking marketplace (Yerevan) — initial schema
--
-- Time model (mirrors app/src/domain/types.ts):
--   a booking = business `date` (Yerevan local) + `start_hour` + whole `hours`.
--   Armenia is UTC+4 all year. Hours may exceed 24: start_hour 25 on business
--   date D is 01:00 of D+1 but still belongs to D's schedule and prices.
--   Weekday index: 0 = Monday … 6 = Sunday.
--
-- Security model:
--   * RLS on every table; published catalogue is world-readable.
--   * Clients never write `bookings` directly. All booking writes go through
--     the SECURITY DEFINER functions at the bottom, which compute the price
--     and validate everything server-side.
--   * Internal helpers live in schema `private`, which PostgREST does not expose.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists btree_gist with schema extensions;

create schema if not exists private;

-- ── Pure helpers (immutable; used by generated column / check constraints) ───

-- Instant at which hour `p_hour` of business date `p_date` starts (UTC+4 fixed).
create function private.slot_ts(p_date date, p_hour int)
returns timestamptz language sql immutable parallel safe as $$
  select (p_date::timestamp + make_interval(hours => p_hour - 4)) at time zone 'UTC'
$$;

-- 0 = Monday … 6 = Sunday
create function private.weekday(p_date date)
returns int language sql immutable parallel safe as $$
  select extract(isodow from p_date)::int - 1
$$;

-- Weekly opening hours: array of exactly 7 entries, each null or
-- {"open": 0..23, "close": open+1..30} (whole hours).
create function private.valid_week_hours(p_hours jsonb)
returns boolean language sql immutable parallel safe as $$
  select case
    when jsonb_typeof(p_hours) <> 'array' then false
    when jsonb_array_length(p_hours) <> 7 then false
    else not exists (
      select 1 from jsonb_array_elements(p_hours) e
      where not case
        when jsonb_typeof(e) = 'null' then true
        when jsonb_typeof(e) <> 'object' then false
        when jsonb_typeof(e -> 'open') <> 'number' or jsonb_typeof(e -> 'close') <> 'number' then false
        else (e ->> 'open')::numeric % 1 = 0 and (e ->> 'close')::numeric % 1 = 0
             and (e ->> 'open')::numeric between 0 and 23
             and (e ->> 'close')::numeric > (e ->> 'open')::numeric
             and (e ->> 'close')::numeric <= 30
      end)
  end
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  phone      text not null default '',          -- E.164, copied from auth.users
  full_name  text not null default '',
  is_owner   boolean not null default false,    -- UI flag: show the venue-owner area
  created_at timestamptz not null default now()
);

create table public.venues (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id),
  name         text not null check (btrim(name) <> ''),
  district     text not null check (district in (
                 'Ajapnyak','Arabkir','Avan','Davtashen','Erebuni','Kanaker-Zeytun',
                 'Kentron','Malatia-Sebastia','Nork-Marash','Nor Nork','Nubarashen','Shengavit')),
  address      text not null default '',
  lat          double precision,
  lng          double precision,
  phone        text not null default '',          -- public contact phone of the venue
  description  text not null default '',
  amenities    text[] not null default '{}' check (amenities <@ array[
                 'parking','showers','changing_rooms','lighting','balls','bibs','cafe','heating']),
  auto_confirm boolean not null default false,    -- off = owner confirms each request
  published    boolean not null default false,
  created_at   timestamptz not null default now()
);

create table public.pitches (
  id             uuid primary key default gen_random_uuid(),
  venue_id       uuid not null references public.venues (id) on delete cascade,
  name           text not null check (btrim(name) <> ''),
  format         text not null check (format in ('5x5','6x6','7x7','8x8','11x11')),
  surface        text not null check (surface in ('artificial','parquet','rubber','natural')),
  cover          text not null check (cover in ('indoor','covered','outdoor')),
  base_price_amd integer not null check (base_price_amd >= 0),
  -- [Mon..Sun] of {"open":h,"close":h} | null (closed)
  hours          jsonb not null check (private.valid_week_hours(hours)),
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);

-- Overrides the base hourly price. When several rules match an hour, the LAST
-- one wins (highest sort_order; the client writes the array index there).
create table public.price_rules (
  id         uuid primary key default gen_random_uuid(),
  pitch_id   uuid not null references public.pitches (id) on delete cascade,
  days       smallint[] not null check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  from_hour  integer not null check (from_hour between 0 and 29),
  to_hour    integer not null check (to_hour between 1 and 30),
  price_amd  integer not null check (price_amd >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (to_hour > from_hour)
);

create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  pitch_id       uuid not null references public.pitches (id) on delete restrict,
  venue_id       uuid not null references public.venues (id) on delete restrict,
  user_id        uuid references public.profiles (id) on delete set null, -- null: manual / block
  date           date not null,                   -- business date, Yerevan
  start_hour     integer not null check (start_hour between 0 and 29),
  hours          integer not null,
  status         text not null check (status in ('pending','confirmed','declined','cancelled','no_show')),
  source         text not null default 'app' check (source in ('app','manual','block')),
  price_amd      integer not null check (price_amd >= 0),
  customer_name  text not null default '',
  customer_phone text not null default '',
  note           text not null default '',
  series_id      uuid,                            -- shared by one weekly series
  created_at     timestamptz not null default now(),
  -- real time span, derived from date + start_hour + hours at +04:00
  period         tstzrange not null generated always as (
                   tstzrange(private.slot_ts(date, start_hour),
                             private.slot_ts(date, start_hour + hours), '[)')) stored,
  -- games are 1..4 h; a block (closed time) may cover up to a whole day
  constraint bookings_hours_check
    check (hours >= 1 and hours <= case when source = 'block' then 24 else 4 end),
  -- THE double-booking guard: no two live bookings of a pitch may overlap in time
  constraint bookings_no_overlap
    exclude using gist (pitch_id with =, period with &&)
    where (status in ('pending','confirmed'))
);

create index venues_owner_idx           on public.venues (owner_id);
create index venues_district_idx        on public.venues (district) where published;
create index pitches_venue_idx          on public.pitches (venue_id);
create index price_rules_pitch_idx      on public.price_rules (pitch_id);
create index bookings_user_date_idx     on public.bookings (user_id, date);
create index bookings_venue_date_idx    on public.bookings (venue_id, date);
create index bookings_venue_pending_idx on public.bookings (venue_id) where status = 'pending';
create index bookings_series_idx        on public.bookings (series_id) where series_id is not null;

-- ── Helpers that read tables ────────────────────────────────────────────────

-- Used inside RLS policies. SECURITY DEFINER so policies of different tables
-- do not reference each other recursively. They only ever answer about the caller.
create function private.is_venue_owner(p_venue_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from venues v where v.id = p_venue_id and v.owner_id = auth.uid())
$$;

create function private.has_booking_at(p_venue_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from bookings b where b.venue_id = p_venue_id and b.user_id = auth.uid())
$$;

-- Price of one hour: last matching rule, else the base price.
create function private.price_at(p_pitch_id uuid, p_base int, p_date date, p_hour int)
returns int language sql stable set search_path = public, pg_temp as $$
  select coalesce((
    select r.price_amd from price_rules r
    where r.pitch_id = p_pitch_id
      and private.weekday(p_date) = any (r.days)
      and r.from_hour <= p_hour and p_hour < r.to_hour
    order by r.sort_order desc, r.created_at desc, r.id desc
    limit 1), p_base)
$$;

-- Every bookable hour of a pitch on a business date, with price and state.
-- No visibility checks here — callers do them.
create function private.pitch_slots(p_pitch_id uuid, p_date date, p_uid uuid)
returns table (hour int, price_amd int, state text)
language sql stable set search_path = public, pg_temp as $$
  select h.hour,
         private.price_at(p.id, p.base_price_amd, p_date, h.hour),
         case when private.slot_ts(p_date, h.hour) <= now() then 'past'
              when b.id is null                             then 'free'
              when b.user_id = p_uid                        then 'mine'
              else 'taken' end
  from pitches p
  cross join lateral (select p.hours -> private.weekday(p_date) as wh) d
  cross join lateral generate_series((d.wh ->> 'open')::int, (d.wh ->> 'close')::int - 1) as h (hour)
  left join lateral (
    select b.id, b.user_id from bookings b
    where b.pitch_id = p.id and b.status in ('pending','confirmed')
      and b.period && tstzrange(private.slot_ts(p_date, h.hour), private.slot_ts(p_date, h.hour + 1), '[)')
    limit 1) b on true
  where p.id = p_pitch_id and jsonb_typeof(d.wh) = 'object'
  order by h.hour
$$;

-- ── Booking rows as the app reads them (bookings + denormalised venue/pitch) ─
-- security_invoker: the caller's RLS applies, so this shows exactly the
-- bookings the caller may see in `bookings`.
create view public.booking_details with (security_invoker = true) as
  select b.id, b.pitch_id, b.venue_id, b.user_id, b.date, b.start_hour, b.hours,
         b.status, b.source, b.price_amd, b.customer_name, b.customer_phone,
         b.note, b.series_id, b.created_at,
         lower(b.period) as starts_at, upper(b.period) as ends_at,
         v.name as venue_name, p.name as pitch_name,
         v.address as venue_address, v.phone as venue_phone
  from public.bookings b
  left join public.venues  v on v.id = b.venue_id
  left join public.pitches p on p.id = b.pitch_id;

-- ── Row Level Security ──────────────────────────────────────────────────────

alter table public.profiles    enable row level security;
alter table public.venues      enable row level security;
alter table public.pitches     enable row level security;
alter table public.price_rules enable row level security;
alter table public.bookings    enable row level security;

-- profiles: only your own row. (Owners get customer phones from
-- bookings.customer_phone of their own venues, never from this table.)
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- venues: published ones are public; owners see/manage their own; a player
-- keeps seeing a venue they have a booking at even if it gets unpublished.
create policy venues_select on public.venues
  for select to anon, authenticated
  using (published or owner_id = auth.uid() or private.has_booking_at(id));
create policy venues_insert_own on public.venues
  for insert to authenticated with check (owner_id = auth.uid());
create policy venues_update_own on public.venues
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy venues_delete_own on public.venues
  for delete to authenticated using (owner_id = auth.uid());

-- pitches: active pitches of published venues are public.
create policy pitches_select on public.pitches
  for select to anon, authenticated
  using ((active and exists (select 1 from public.venues v where v.id = venue_id and v.published))
         or private.is_venue_owner(venue_id)
         or private.has_booking_at(venue_id));
create policy pitches_insert_own on public.pitches
  for insert to authenticated with check (private.is_venue_owner(venue_id));
create policy pitches_update_own on public.pitches
  for update to authenticated
  using (private.is_venue_owner(venue_id)) with check (private.is_venue_owner(venue_id));
create policy pitches_delete_own on public.pitches
  for delete to authenticated using (private.is_venue_owner(venue_id));

-- price rules: visible whenever the pitch is visible; managed by the venue owner.
create policy price_rules_select on public.price_rules
  for select to anon, authenticated
  using (exists (select 1 from public.pitches p where p.id = pitch_id));
create policy price_rules_insert_own on public.price_rules
  for insert to authenticated
  with check (exists (select 1 from public.pitches p
                      where p.id = pitch_id and private.is_venue_owner(p.venue_id)));
create policy price_rules_update_own on public.price_rules
  for update to authenticated
  using (exists (select 1 from public.pitches p
                 where p.id = pitch_id and private.is_venue_owner(p.venue_id)))
  with check (exists (select 1 from public.pitches p
                      where p.id = pitch_id and private.is_venue_owner(p.venue_id)));
create policy price_rules_delete_own on public.price_rules
  for delete to authenticated
  using (exists (select 1 from public.pitches p
                 where p.id = pitch_id and private.is_venue_owner(p.venue_id)));

-- bookings: read-only for clients. Players see their own, owners see their
-- venues'. There are deliberately NO insert/update/delete policies.
create policy bookings_select on public.bookings
  for select to authenticated
  using (user_id = auth.uid() or private.is_venue_owner(venue_id));

-- ── Profile bootstrap from auth.users ───────────────────────────────────────

create function public.handle_auth_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  -- Supabase stores phones without the leading "+"; the app uses E.164.
  v_phone text := coalesce(new.phone, '');
begin
  if v_phone <> '' and left(v_phone, 1) <> '+' then
    v_phone := '+' || v_phone;
  end if;
  insert into public.profiles (id, phone, full_name)
  values (new.id, v_phone, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do update set phone = excluded.phone;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_auth_user();

create trigger on_auth_user_phone_changed
  after update of phone on auth.users
  for each row when (old.phone is distinct from new.phone)
  execute function public.handle_auth_user();

-- users that existed before this migration
insert into public.profiles (id, phone, full_name)
select u.id,
       case when coalesce(u.phone, '') = '' or left(u.phone, 1) = '+' then coalesce(u.phone, '')
            else '+' || u.phone end,
       coalesce(u.raw_user_meta_data ->> 'full_name', '')
from auth.users u
on conflict (id) do nothing;

-- ════════════════════════════════════════════════════════════════════════════
-- RPC — the only way bookings are written.
-- Errors are raised with a stable code as the whole message:
--   not_signed_in | not_allowed | not_found | invalid_input
--   slot_taken | closed | in_past | too_late
-- ════════════════════════════════════════════════════════════════════════════

-- Shared engine of create_booking / create_manual_booking.
-- Places p_weeks weekly occurrences. A failing occurrence is skipped and
-- reported, except the first one, which aborts everything with its code.
create function private.place_bookings(
  p_pitch public.pitches, p_date date, p_start_hour int, p_hours int, p_weeks int,
  p_source text, p_status text, p_user_id uuid,
  p_customer_name text, p_customer_phone text, p_note text,
  p_enforce_opening boolean)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  v_series  uuid := case when p_weeks > 1 then gen_random_uuid() end;
  v_created uuid[] := '{}';
  v_skipped date[] := '{}';
  v_date    date;
  v_wh      jsonb;
  v_fail    text;
  v_price   int;
  v_id      uuid;
begin
  for i in 0 .. p_weeks - 1 loop
    v_date := p_date + 7 * i;
    v_fail := null;

    if private.slot_ts(v_date, p_start_hour) <= now() then
      v_fail := 'in_past';
    elsif p_enforce_opening then
      v_wh := p_pitch.hours -> private.weekday(v_date);
      if jsonb_typeof(v_wh) is distinct from 'object'
         or p_start_hour < (v_wh ->> 'open')::int
         or p_start_hour + p_hours > (v_wh ->> 'close')::int then
        v_fail := 'closed';
      end if;
    end if;

    if v_fail is null then
      if p_source = 'block' then
        v_price := 0;
      else
        select coalesce(sum(private.price_at(p_pitch.id, p_pitch.base_price_amd, v_date, h)), 0)::int
          into v_price
        from generate_series(p_start_hour, p_start_hour + p_hours - 1) h;
      end if;
      begin
        insert into bookings (pitch_id, venue_id, user_id, date, start_hour, hours, status, source,
                              price_amd, customer_name, customer_phone, note, series_id)
        values (p_pitch.id, p_pitch.venue_id, p_user_id, v_date, p_start_hour, p_hours, p_status, p_source,
                v_price, p_customer_name, p_customer_phone, p_note, v_series)
        returning id into v_id;
        v_created := v_created || v_id;
      exception when exclusion_violation then
        v_fail := 'slot_taken';      -- also covers two people racing for one slot
      end;
    end if;

    if v_fail is not null then
      if i = 0 then
        raise exception '%', v_fail;
      end if;
      v_skipped := v_skipped || v_date;
    end if;
  end loop;

  return jsonb_build_object(
    'created', (select coalesce(jsonb_agg(to_jsonb(d) order by d.date), '[]'::jsonb)
                from booking_details d where d.id = any (v_created)),
    'skipped_dates', to_jsonb(v_skipped));
end $$;

-- Availability of one pitch on one business date. Safe for anonymous users:
-- it says an hour is taken, never by whom.
create function public.get_slots(p_pitch_id uuid, p_date date)
returns table (hour int, price_amd int, state text)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.hour, s.price_amd, s.state
  from pitches p
  join venues v on v.id = p.venue_id
  cross join lateral private.pitch_slots(p.id, p_date, auth.uid()) s
  where p.id = p_pitch_id
    and ((p.active and v.published) or v.owner_id = auth.uid())
  order by s.hour
$$;

-- Player books a slot (optionally as a weekly series of p_weeks occurrences).
create function public.create_booking(
  p_pitch_id uuid, p_date date, p_start_hour int, p_hours int,
  p_weeks int default 1, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := auth.uid();
  v_pitch   pitches;
  v_venue   venues;
  v_profile profiles;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_date is null or p_start_hour is null or p_start_hour not between 0 and 29
     or p_hours is null or p_hours not between 1 and 4
     or coalesce(p_weeks, 1) not between 1 and 12 then
    raise exception 'invalid_input';
  end if;

  select * into v_pitch from pitches where id = p_pitch_id;
  select * into v_venue from venues where id = v_pitch.venue_id;
  if v_venue.id is null or not v_pitch.active or not v_venue.published then
    raise exception 'not_found';
  end if;
  select * into v_profile from profiles where id = v_uid;
  if v_profile.id is null then raise exception 'not_signed_in'; end if;

  return private.place_bookings(
    v_pitch, p_date, p_start_hour, p_hours, coalesce(p_weeks, 1), 'app',
    case when v_venue.auto_confirm then 'confirmed' else 'pending' end,
    v_uid, v_profile.full_name, v_profile.phone, coalesce(p_note, ''), true);
end $$;

-- Player cancels an own pending/confirmed booking, at the latest 3 hours
-- before it starts. With p_whole_series every occurrence of the series that
-- can still be cancelled is cancelled. Returns the number of cancelled rows.
create function public.cancel_booking(p_id uuid, p_whole_series boolean default false)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_b   bookings;
  v_n   integer;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_b from bookings where id = p_id and user_id = v_uid;
  if v_b.id is null then raise exception 'not_found'; end if;

  if coalesce(p_whole_series, false) and v_b.series_id is not null then
    update bookings set status = 'cancelled'
    where series_id = v_b.series_id and user_id = v_uid
      and status in ('pending','confirmed')
      and lower(period) >= now() + interval '3 hours';
    get diagnostics v_n = row_count;
    if v_n = 0 then raise exception 'too_late'; end if;
    return v_n;
  end if;

  if v_b.status not in ('pending','confirmed') then raise exception 'not_allowed'; end if;
  if lower(v_b.period) < now() + interval '3 hours' then raise exception 'too_late'; end if;
  update bookings set status = 'cancelled' where id = v_b.id;
  return 1;
end $$;

-- Venue owner accepts or declines a pending request.
create function public.respond_to_booking(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_b   bookings;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_accept is null then raise exception 'invalid_input'; end if;
  select * into v_b from bookings where id = p_id;
  -- same answer for "does not exist" and "not yours": do not leak existence
  if v_b.id is null or not exists (select 1 from venues where id = v_b.venue_id and owner_id = v_uid) then
    raise exception 'not_allowed';
  end if;
  if v_b.status <> 'pending' then raise exception 'not_allowed'; end if;
  update bookings set status = case when p_accept then 'confirmed' else 'declined' end
  where id = v_b.id;
end $$;

-- Venue owner enters a phone/walk-in booking ('manual') or closes time ('block').
-- Always confirmed. Blocks cost 0, may last up to 24 h and ignore opening hours.
create function public.create_manual_booking(
  p_pitch_id uuid, p_date date, p_start_hour int, p_hours int,
  p_weeks int default 1, p_source text default 'manual',
  p_customer_name text default '', p_customer_phone text default '', p_note text default '')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_pitch pitches;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_pitch from pitches where id = p_pitch_id;
  if v_pitch.id is null
     or not exists (select 1 from venues where id = v_pitch.venue_id and owner_id = v_uid) then
    raise exception 'not_allowed';
  end if;
  if p_source is null or p_source not in ('manual','block')
     or p_date is null or p_start_hour is null or p_start_hour not between 0 and 29
     or p_hours is null or p_hours < 1
     or p_hours > (case when p_source = 'block' then 24 else 4 end)
     or coalesce(p_weeks, 1) not between 1 and 26 then
    raise exception 'invalid_input';
  end if;

  return private.place_bookings(
    v_pitch, p_date, p_start_hour, p_hours, coalesce(p_weeks, 1), p_source, 'confirmed', null,
    case when p_source = 'block' then '' else coalesce(p_customer_name, '') end,
    case when p_source = 'block' then '' else coalesce(p_customer_phone, '') end,
    coalesce(p_note, ''),
    p_source <> 'block');
end $$;

-- Venue owner cancels a booking / removes a manual entry or block ('cancelled'),
-- or marks a confirmed game that has already started as 'no_show'.
-- p_whole_series (cancel only): also cancels the not-yet-started occurrences of
-- the series. Returns the number of changed rows.
create function public.owner_set_status(p_id uuid, p_status text, p_whole_series boolean default false)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_b   bookings;
  v_n   integer;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_status is null or p_status not in ('cancelled','no_show') then
    raise exception 'invalid_input';
  end if;
  select * into v_b from bookings where id = p_id;
  if v_b.id is null or not exists (select 1 from venues where id = v_b.venue_id and owner_id = v_uid) then
    raise exception 'not_allowed';
  end if;

  if p_status = 'no_show' then
    if v_b.status <> 'confirmed' or v_b.source = 'block' or lower(v_b.period) > now() then
      raise exception 'not_allowed';
    end if;
    update bookings set status = 'no_show' where id = v_b.id;
    return 1;
  end if;

  if v_b.status not in ('pending','confirmed') then raise exception 'not_allowed'; end if;
  update bookings set status = 'cancelled'
  where status in ('pending','confirmed')
    and (id = v_b.id
         or (coalesce(p_whole_series, false) and v_b.series_id is not null
             and series_id = v_b.series_id and venue_id = v_b.venue_id
             and lower(period) > now()));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Search. Returns a JSON array of
--   {venue: <venues row + pitches[<pitches row + price_rules[]>]>,
--    min_price_amd, max_price_amd, free_hours: int[] | null}
-- A venue matches when it is published and has an active pitch satisfying the
-- format/cover filters; with p_date it must also have a free hour that day
-- (exactly p_hour when given). Prices and free hours are computed over the
-- matching pitches; venue.pitches lists all active pitches.
create function public.list_venues(
  p_district text default null, p_format text default null, p_cover text default null,
  p_date date default null, p_hour int default null, p_query text default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with matching as (
    select p.id, p.venue_id, p.base_price_amd
    from pitches p
    join venues v on v.id = p.venue_id
    where v.published and p.active
      and (p_district is null or v.district = p_district)
      and (p_format is null or p.format = p_format)
      and (p_cover is null or p.cover = p_cover)
      and (coalesce(btrim(p_query), '') = ''
           or position(lower(btrim(p_query)) in lower(v.name || ' ' || v.address || ' ' || v.district)) > 0)
  ),
  free as (
    select distinct m.venue_id, s.hour
    from matching m
    cross join lateral private.pitch_slots(m.id, p_date, auth.uid()) s
    where p_date is not null and s.state = 'free'
  ),
  prices as (
    select m.venue_id,
           min(least(m.base_price_amd, r.lo))    as lo,
           max(greatest(m.base_price_amd, r.hi)) as hi
    from matching m
    left join lateral (select min(price_amd) as lo, max(price_amd) as hi
                       from price_rules where pitch_id = m.id) r on true
    group by m.venue_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'venue', to_jsonb(v) || jsonb_build_object('pitches', (
              select coalesce(jsonb_agg(
                       to_jsonb(p) || jsonb_build_object('price_rules', (
                         select coalesce(jsonb_agg(to_jsonb(r) order by r.sort_order, r.created_at, r.id), '[]'::jsonb)
                         from price_rules r where r.pitch_id = p.id))
                       order by p.created_at, p.name), '[]'::jsonb)
              from pitches p where p.venue_id = v.id and p.active)),
           'min_price_amd', pr.lo,
           'max_price_amd', pr.hi,
           'free_hours', case when p_date is null then null else (
              select coalesce(jsonb_agg(f.hour order by f.hour), '[]'::jsonb)
              from free f where f.venue_id = v.id) end)
         order by v.name), '[]'::jsonb)
  from prices pr
  join venues v on v.id = pr.venue_id
  where p_date is null
     or exists (select 1 from free f
                where f.venue_id = v.id and (p_hour is null or f.hour = p_hour))
$$;

-- ── Privileges ──────────────────────────────────────────────────────────────
-- Supabase's default privileges hand ALL on new public tables/functions to
-- anon and authenticated; take that back and grant exactly what is needed.

grant usage on schema public, private to anon, authenticated;

revoke all on public.profiles, public.venues, public.pitches, public.price_rules,
              public.bookings, public.booking_details from public, anon, authenticated;

grant select on public.venues, public.pitches, public.price_rules to anon, authenticated;
grant insert, update, delete on public.venues, public.pitches, public.price_rules to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, is_owner) on public.profiles to authenticated;
grant select on public.bookings, public.booking_details to authenticated;   -- read-only

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.handle_auth_user(),
                       public.get_slots(uuid, date),
                       public.list_venues(text, text, text, date, int, text),
                       public.create_booking(uuid, date, int, int, int, text),
                       public.cancel_booking(uuid, boolean),
                       public.respond_to_booking(uuid, boolean),
                       public.create_manual_booking(uuid, date, int, int, int, text, text, text, text),
                       public.owner_set_status(uuid, text, boolean)
  from public, anon, authenticated;

-- needed by RLS policies / the pitches.hours check when clients write
grant execute on function private.is_venue_owner(uuid), private.has_booking_at(uuid),
                          private.valid_week_hours(jsonb) to anon, authenticated;

grant execute on function public.get_slots(uuid, date),
                          public.list_venues(text, text, text, date, int, text) to anon, authenticated;
-- anon may call these too, so a signed-out client gets a clean `not_signed_in`
grant execute on function public.create_booking(uuid, date, int, int, int, text),
                          public.cancel_booking(uuid, boolean),
                          public.respond_to_booking(uuid, boolean),
                          public.create_manual_booking(uuid, date, int, int, int, text, text, text, text),
                          public.owner_set_status(uuid, text, boolean) to anon, authenticated;

grant all on all tables in schema public to service_role;
grant usage on schema private to service_role;
grant execute on all functions in schema public  to service_role;
grant execute on all functions in schema private to service_role;
