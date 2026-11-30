-- Demo data: 7 FICTIONAL venues in different Yerevan districts.
-- None of these names, addresses or phone numbers belong to a real business.
-- Safe to run more than once (fixed ids, ON CONFLICT DO NOTHING).

-- ── Demo owner ──────────────────────────────────────────────────────────────
-- A placeholder account that owns the demo venues. The profiles row is created
-- by the on_auth_user_created trigger. To manage the demo venues with your own
-- phone number, sign in once and re-assign them (see README).
insert into auth.users (id, instance_id, aud, role, phone, phone_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('d0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', '37455000001', now(),
        '{"provider":"phone","providers":["phone"]}', '{"full_name":"Demo Owner"}', now(), now())
on conflict (id) do nothing;

update public.profiles set full_name = 'Demo Owner', is_owner = true
where id = 'd0000000-0000-4000-8000-000000000001';

-- ── Venues ──────────────────────────────────────────────────────────────────
insert into public.venues (id, owner_id, name, district, address, lat, lng, phone, description,
                           amenities, auto_confirm, published) values
('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
 'Apricot Fives Arena (demo)', 'Kentron', '101 Demo Street', 40.1790, 44.5130, '+37455000101',
 'Fictional demo venue. Two covered 5-a-side pitches in the centre, open late.',
 '{parking,changing_rooms,showers,lighting,balls,bibs}', true, true),
('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001',
 'Blue Stork Football Hub (demo)', 'Arabkir', '202 Sample Avenue', 40.2050, 44.5060, '+37455000102',
 'Fictional demo venue. Heated indoor hall with parquet and a 7-a-side outdoor pitch.',
 '{parking,changing_rooms,showers,lighting,heating,cafe}', false, true),
('a0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000001',
 'Pomegranate Pitch Club (demo)', 'Davtashen', '303 Placeholder Lane', 40.2230, 44.4900, '+37455000103',
 'Fictional demo venue. Three artificial pitches from 5x5 to 8x8.',
 '{parking,changing_rooms,lighting,balls,bibs,cafe}', true, true),
('a0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001',
 'Tuff Stone Arena (demo)', 'Shengavit', '404 Example Road', 40.1530, 44.4850, '+37455000104',
 'Fictional demo venue. Night football until 02:00 on Fridays and Saturdays.',
 '{parking,changing_rooms,showers,lighting}', false, true),
('a0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000001',
 'Masis View Fields (demo)', 'Erebuni', '505 Test Boulevard', 40.1400, 44.5300, '+37455000105',
 'Fictional demo venue. Full-size natural grass pitch plus a 6x6 cage.',
 '{parking,changing_rooms,showers,lighting,cafe}', false, true),
('a0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000001',
 'Duduk Dome (demo)', 'Nor Nork', '606 Fictional Drive', 40.1950, 44.5700, '+37455000106',
 'Fictional demo venue. Air dome with heating — play all winter.',
 '{parking,changing_rooms,showers,lighting,heating,balls,bibs}', true, true),
('a0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000001',
 'Seven Springs Soccer Yard (demo)', 'Ajapnyak', '707 Mock Street', 40.2000, 44.4650, '+37455000107',
 'Fictional demo venue. Budget-friendly rubber pitch in the yard, closed on Mondays.',
 '{lighting,balls,bibs}', true, true)
on conflict (id) do nothing;

-- ── Pitches ─────────────────────────────────────────────────────────────────
-- hours = [Mon, Tue, Wed, Thu, Fri, Sat, Sun]; close > 24 means after midnight.
-- wk(open, close, fri_sat_close): same hours every day, later close on Fri/Sat.
create function pg_temp.wk(p_open int, p_close int, p_late int default null)
returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('open', p_open,
                                      'close', case when d in (4, 5) then coalesce(p_late, p_close) else p_close end)
                   order by d)
  from generate_series(0, 6) d
$$;

insert into public.pitches (id, venue_id, name, format, surface, cover, base_price_amd, hours) values
-- Apricot Fives Arena
('b0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000001', 'Pitch A', '5x5', 'artificial', 'covered', 15000, pg_temp.wk(9, 24, 26)),
('b0000000-0000-4000-8000-000000000102', 'a0000000-0000-4000-8000-000000000001', 'Pitch B', '5x5', 'artificial', 'covered', 15000, pg_temp.wk(9, 24, 26)),
-- Blue Stork Football Hub
('b0000000-0000-4000-8000-000000000201', 'a0000000-0000-4000-8000-000000000002', 'Indoor hall', '5x5', 'parquet', 'indoor', 18000, pg_temp.wk(8, 24)),
('b0000000-0000-4000-8000-000000000202', 'a0000000-0000-4000-8000-000000000002', 'Outdoor 7x7', '7x7', 'artificial', 'outdoor', 16000, pg_temp.wk(9, 23)),
-- Pomegranate Pitch Club
('b0000000-0000-4000-8000-000000000301', 'a0000000-0000-4000-8000-000000000003', 'Small', '5x5', 'artificial', 'outdoor', 12000, pg_temp.wk(9, 24)),
('b0000000-0000-4000-8000-000000000302', 'a0000000-0000-4000-8000-000000000003', 'Medium', '6x6', 'artificial', 'outdoor', 14000, pg_temp.wk(9, 24)),
('b0000000-0000-4000-8000-000000000303', 'a0000000-0000-4000-8000-000000000003', 'Large', '8x8', 'artificial', 'outdoor', 18000, pg_temp.wk(9, 24)),
-- Tuff Stone Arena
('b0000000-0000-4000-8000-000000000401', 'a0000000-0000-4000-8000-000000000004', 'Main pitch', '6x6', 'artificial', 'covered', 14000, pg_temp.wk(10, 24, 26)),
('b0000000-0000-4000-8000-000000000402', 'a0000000-0000-4000-8000-000000000004', 'Side pitch', '5x5', 'artificial', 'outdoor', 12000, pg_temp.wk(10, 24, 26)),
-- Masis View Fields
('b0000000-0000-4000-8000-000000000501', 'a0000000-0000-4000-8000-000000000005', 'Grass 11x11', '11x11', 'natural', 'outdoor', 18000, pg_temp.wk(9, 22)),
('b0000000-0000-4000-8000-000000000502', 'a0000000-0000-4000-8000-000000000005', 'Cage 6x6', '6x6', 'artificial', 'outdoor', 13000, pg_temp.wk(9, 24)),
-- Duduk Dome
('b0000000-0000-4000-8000-000000000601', 'a0000000-0000-4000-8000-000000000006', 'Dome pitch', '7x7', 'artificial', 'indoor', 17000, pg_temp.wk(8, 24, 26)),
-- Seven Springs Soccer Yard (closed on Mondays)
('b0000000-0000-4000-8000-000000000701', 'a0000000-0000-4000-8000-000000000007', 'Yard pitch', '5x5', 'rubber', 'outdoor', 12000,
 jsonb_set(pg_temp.wk(10, 23), '{0}', 'null'))
on conflict (id) do nothing;

-- ── Price rules ─────────────────────────────────────────────────────────────
-- Every pitch gets: weekday evenings, and (later rule = wins) the whole weekend.
-- Pitches that stay open after midnight get a night rule for Fri/Sat on top.
insert into public.price_rules (id, pitch_id, days, from_hour, to_hour, price_amd, sort_order)
select md5(p.id::text || r.sort_order)::uuid, p.id, r.days, r.from_hour, r.to_hour,
       -- evening = base + 6000, weekend = base + 8000, night = base + 10000 (capped at 28,000)
       least(p.base_price_amd + r.surcharge, 28000), r.sort_order
from public.pitches p
cross join (values
  ('{0,1,2,3,4}'::smallint[], 18, 24, 6000, 0),
  ('{5,6}'::smallint[],        9, 24, 8000, 1),
  ('{4,5}'::smallint[],       22, 26, 10000, 2)
) as r (days, from_hour, to_hour, surcharge, sort_order)
where p.venue_id in (select id from public.venues
                     where owner_id = 'd0000000-0000-4000-8000-000000000001')
  and (r.sort_order < 2 or (p.hours -> 4 ->> 'close')::int > 24)
on conflict (id) do nothing;
