-- Weekly series (skip semantics), manual bookings / blocks, owner status changes.
-- Series under test: PX, Mondays 20:00, 4 weeks starting t.dow(0, 28).

select t.login('B');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(0, 28) + 14, 20, 1, 1, 'block')$$,
                'not_allowed', 'a non-owner cannot create a manual booking / block');
select t.login('Y');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(0, 28) + 14, 20, 1, 1, 'block')$$,
                'not_allowed', 'owner of another venue cannot create a block here');
select t.anon();
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(0, 28) + 14, 20, 1, 1, 'block')$$,
                'not_signed_in', 'anonymous manual booking → not_signed_in');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 28), 20, 1)$$,
                'not_signed_in', 'anonymous create_booking → not_signed_in');

select t.login('X');
do $$
declare r jsonb; b jsonb;
begin
  -- week 3 of the series is blocked by the owner
  r := public.create_manual_booking(t.id('PX'), t.dow(0, 28) + 14, 20, 1, 1, 'block', 'ignored', '+1', 'maintenance');
  b := r -> 'created' -> 0;
  perform t.remember('blk', t.first_id(r));
  perform t.eq(concat_ws('|', b ->> 'source', b ->> 'status', b ->> 'price_amd', b ->> 'customer_name', coalesce(b ->> 'user_id', 'null')),
               'block|confirmed|0||null', 'block: confirmed, price 0, no customer, no user');

  r := public.create_manual_booking(t.id('PX'), t.dow(6, 28), 3, 24, 1, 'block');
  perform t.ok(t.first_id(r) is not null, 'block may be placed outside opening hours (closed Sunday) and last 24 h');

  r := public.create_manual_booking(t.id('PX'), t.dow(1, 28), 19, 2, 1, 'manual', 'Walk-in Vazgen', '+37499123456', 'cash');
  b := r -> 'created' -> 0;
  perform t.remember('man', t.first_id(r));
  perform t.eq(concat_ws('|', b ->> 'source', b ->> 'status', b ->> 'price_amd', b ->> 'customer_name', b ->> 'customer_phone'),
               'manual|confirmed|36000|Walk-in Vazgen|+37499123456', 'manual booking: confirmed, priced by the rules, customer stored');
end $$;
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(6, 28) + 7, 12, 1, 1, 'manual', 'x')$$,
                'closed', 'manual (non-block) booking still respects opening hours');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(1, 28), 20, 1, 1, 'manual', 'x')$$,
                'slot_taken', 'manual booking over an existing one → slot_taken');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(1, 28), 12, 5, 1, 'manual', 'x')$$,
                'invalid_input', 'manual booking longer than 4 h → invalid_input');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(1, 28), 12, 1, 27, 'manual', 'x')$$,
                'invalid_input', 'manual series longer than 26 weeks → invalid_input');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(1, 28), 12, 1, 1, 'app', 'x')$$,
                'invalid_input', 'manual booking with source app → invalid_input');
do $$
declare r jsonb;
begin
  r := public.create_manual_booking(t.id('PX'), t.dow(2, 28), 10, 1, 26, 'manual', 'Wednesday league');
  perform t.eq(jsonb_array_length(r -> 'created')::text, '26', 'owner can create a 26-week manual series');
end $$;

-- player series over the blocked week
select t.login('A');
do $$
declare r jsonb; n int;
begin
  r := public.create_booking(t.id('PX'), t.dow(0, 28), 20, 1, 4);
  perform t.remember('sA', t.first_id(r));
  perform t.eq(jsonb_array_length(r -> 'created')::text, '3', 'series of 4 weeks: 3 occurrences created');
  perform t.eq(r -> 'skipped_dates' ->> 0, (t.dow(0, 28) + 14)::text, 'series: the taken week is reported in skipped_dates');
  perform t.eq(jsonb_array_length(r -> 'skipped_dates')::text, '1', 'series: exactly one skipped date');
  select count(distinct b ->> 'series_id') into n from jsonb_array_elements(r -> 'created') b where b ->> 'series_id' is not null;
  perform t.eq(n::text, '1', 'series: all occurrences share one series_id');
  perform t.eq((select string_agg(b ->> 'date', ',' order by b ->> 'date') from jsonb_array_elements(r -> 'created') b),
               concat_ws(',', t.dow(0, 28), t.dow(0, 28) + 7, t.dow(0, 28) + 21), 'series: weekly dates, 7 days apart');
end $$;

select t.login('B');
-- first occurrence = the week A already holds → whole call fails, nothing is created
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 28) + 7, 20, 1, 4)$$,
                'slot_taken', 'series whose FIRST occurrence is taken → slot_taken');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 28) + 14, 20, 1, 2)$$,
                'slot_taken', 'series whose first occurrence is blocked by the owner → slot_taken');
select t.eq((select count(*) from public.bookings where pitch_id = t.id('PX'))::text, '0',
            'a failed series is rolled back completely (no partial bookings)');
do $$
declare r jsonb;
begin
  -- Tuesdays 19:00 ×3; the second Tuesday is taken by the walk-in entered above
  r := public.create_booking(t.id('PX'), t.dow(1, 21), 19, 1, 3);
  perform t.eq(jsonb_array_length(r -> 'created')::text || '/' || (r -> 'skipped_dates' ->> 0),
               '2/' || t.dow(1, 28)::text, 'series: a middle occurrence taken by a manual booking is skipped');
  perform t.remember('sB', t.first_id(r));
end $$;

-- player cancels a whole series
select t.eq(public.cancel_booking(t.id('sB'), true)::text, '2', 'cancel_booking(whole series) cancels every occurrence');
select t.eq((select count(*) from public.bookings where pitch_id = t.id('PX') and status = 'cancelled')::text, '2',
            'both occurrences are cancelled');

-- owner status changes
select t.throws($$select public.owner_set_status(t.id('sA'), 'cancelled')$$, 'not_allowed', 'a player cannot use owner_set_status');
select t.login('Y');
select t.throws($$select public.owner_set_status(t.id('sA'), 'cancelled')$$, 'not_allowed', 'owner of another venue cannot change the booking');
select t.login('X');
select t.throws($$select public.owner_set_status(t.id('sA'), 'confirmed')$$, 'invalid_input', 'owner_set_status only accepts cancelled / no_show');
select t.throws($$select public.owner_set_status(t.id('sA'), 'no_show')$$, 'not_allowed', 'no_show before the game has started → not_allowed');
select t.eq(public.owner_set_status(t.id('blk'), 'cancelled')::text, '1', 'owner removes the block');
select t.eq(t.state('PX', t.dow(0, 28) + 14, 20), 'free', 'removed block frees the slot');
select t.eq(public.owner_set_status(t.id('sA'), 'cancelled', true)::text, '3', 'owner cancels a player''s whole series (3 rows)');
select t.eq((select count(*) from public.bookings where series_id = (select series_id from public.bookings where id = t.id('sA')) and status <> 'cancelled')::text,
            '0', 'every occurrence of the series is cancelled');
select t.eq(public.owner_set_status(t.id('man'), 'cancelled')::text, '1', 'owner removes a manual entry');

-- no_show on a game that has started (row planted as table owner; functions refuse past bookings)
reset role;
insert into public.bookings (id, pitch_id, venue_id, user_id, date, start_hour, hours, status, source, price_amd, customer_phone)
values ('44444444-0000-4000-8000-000000000001', t.id('PX'), t.id('VX'), t.id('A'), t.today() - 2, 12, 1, 'confirmed', 'app', 12000, '+37491000001');
select t.login('X');
select t.eq(public.owner_set_status('44444444-0000-4000-8000-000000000001', 'no_show')::text, '1', 'owner marks a played-time booking as no_show');
reset role;
