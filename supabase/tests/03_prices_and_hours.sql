-- Price rule resolution and opening hours (incl. after-midnight), as anon.
select t.anon();

select t.eq(t.price('PX', t.dow(0), 10)::text, '12000', 'price: Monday 10:00 → base price');
select t.eq(t.price('PX', t.dow(0), 17)::text, '12000', 'price: Monday 17:00 → base (rule starts at 18)');
select t.eq(t.price('PX', t.dow(0), 18)::text, '18000', 'price: Monday 18:00 → evening rule (from_hour inclusive)');
select t.eq(t.price('PX', t.dow(0), 23)::text, '18000', 'price: Monday 23:00 → evening rule (to_hour exclusive at 24)');
select t.eq(t.price('PX', t.dow(5), 10)::text, '22000', 'price: Saturday 10:00 → weekend rule');
select t.eq(t.price('PX', t.dow(5), 19)::text, '22000', 'price: Saturday 19:00 → last matching rule wins over evening rule');
select t.eq(t.price('PX', t.dow(4), 19)::text, '18000', 'price: Friday 19:00 → evening rule');
select t.eq(t.price('PX', t.dow(4), 23)::text, '25000', 'price: Friday 23:00 → Friday-night rule wins (last)');
select t.eq(t.price('PX', t.dow(4), 25)::text, '25000', 'price: Friday hour 25 (Sat 01:00) priced by FRIDAY rules');
select t.eq(t.price('PX', t.dow(5), 25)::text, '22000', 'price: Saturday hour 25 (Sun 01:00) priced by Saturday rules');

select t.eq((select min(hour) || '-' || max(hour) || '/' || count(*) from public.get_slots(t.id('PX'), t.dow(0))),
            '9-23/15', 'hours: Monday offers hours 9..23');
select t.eq((select min(hour) || '-' || max(hour) || '/' || count(*) from public.get_slots(t.id('PX'), t.dow(4))),
            '9-25/17', 'hours: Friday offers hours 9..25 (until 02:00)');
select t.eq((select count(*) from public.get_slots(t.id('PX'), t.dow(6)))::text,
            '0', 'hours: Sunday is closed → no slots');
select t.eq((select count(*) from public.get_slots(t.id('PX'), t.dow(0)) where state <> 'free')::text,
            '0', 'slots: a future empty day is all free');
select t.eq((select count(*) from public.get_slots(t.id('PX'), t.today() - 1) where state <> 'past')::text,
            '0', 'slots: yesterday is all past');
select t.eq((select string_agg(distinct state, ',') from public.get_slots(t.id('PY'), t.today()) where hour <= t.cur_hour()),
            'past', 'slots: today, hours that already started are past (start <= now)');
select t.eq(t.state('PY', t.today(), t.cur_hour() + 1), 'free', 'slots: today, the next hour is still free');

-- bookings against opening hours
select t.login('A');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(6, 14), 12, 1)$$, 'closed', 'booking on a closed day → closed');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 14), 8, 1)$$,  'closed', 'booking before opening → closed');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 14), 23, 2)$$, 'closed', 'booking running past closing (Mon 23:00 +2h) → closed');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(4, 14), 25, 2)$$, 'closed', 'booking running past 02:00 closing → closed');
select t.throws($$select public.create_booking(t.id('PX'), t.today() - 1, 12, 1)$$, 'in_past', 'booking yesterday → in_past');
select t.throws($$select public.create_booking(t.id('PY'), t.today(), t.cur_hour(), 1)$$, 'in_past', 'booking the hour that already started → in_past');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 14), 12, 5)$$, 'invalid_input', 'more than 4 hours → invalid_input');
select t.throws($$select public.create_booking(t.id('PX'), t.dow(0, 14), 12, 1, 13)$$, 'invalid_input', 'more than 12 weeks → invalid_input');
select t.throws($$select public.create_booking(t.id('PH'), t.dow(0, 14), 12, 1)$$, 'not_found', 'booking a pitch of an unpublished venue → not_found');

do $$
declare r jsonb; b jsonb;
begin
  -- Friday 21:00–24:00 = 18000 + 25000 + 25000
  r := public.create_booking(t.id('PX'), t.dow(4, 14), 21, 3, 1, 'bring bibs');
  b := r -> 'created' -> 0;
  perform t.eq(b ->> 'price_amd', '68000', 'booking price = sum of per-hour prices, computed server-side');
  perform t.eq(b ->> 'status', 'confirmed', 'auto_confirm venue → booking is confirmed at once');
  perform t.eq(concat_ws('|', b ->> 'customer_name', b ->> 'customer_phone', b ->> 'source', b ->> 'note'),
               'Player A|+37491000001|app|bring bibs', 'customer name/phone copied from the profile');
  perform t.eq(concat_ws('|', b ->> 'venue_name', b ->> 'pitch_name', b ->> 'venue_address', b ->> 'venue_phone'),
               'Test Venue X|X main|1 Test St|+37410000001', 'result rows carry denormalised venue/pitch fields');
  perform t.eq(jsonb_array_length(r -> 'skipped_dates')::text || (b ->> 'series_id' is null)::text, '0true',
               'single booking: no skipped dates, no series_id');

  -- after-midnight play: Friday hour 24 for 2h = Saturday 00:00–02:00
  r := public.create_booking(t.id('PX'), t.dow(4, 14), 24, 2);
  perform t.eq((r -> 'created' -> 0 ->> 'starts_at')::timestamptz::text,
               ((t.dow(4, 14) + 1)::text || ' 00:00:00+04')::timestamptz::text,
               'after-midnight booking (Fri hour 24) starts Saturday 00:00 +04:00');
  perform t.eq(t.state('PX', t.dow(4, 14), 25), 'mine', 'after-midnight slot shows as mine for the booker');
end $$;

-- the real time span is what counts: a Saturday block at 01:00 hits Friday's hour 25
select t.login('X');
select t.throws($$select public.create_manual_booking(t.id('PX'), t.dow(4, 14) + 1, 1, 1, 1, 'block')$$,
                'slot_taken', 'Saturday 01:00 block collides with Friday''s hour-25 booking (same instant)');
reset role;
