-- Double booking, pending/declined/cancelled life cycle. Venue Y confirms by hand.
select t.login('A');
do $$
declare r jsonb;
begin
  r := public.create_booking(t.id('PY'), t.today() + 10, 10, 2);          -- 10:00–12:00
  perform t.remember('bA', t.first_id(r));
  perform t.eq(r -> 'created' -> 0 ->> 'status', 'pending', 'venue without auto_confirm → booking is pending');
  perform t.eq(t.state('PY', t.today() + 10, 10) || ',' || t.state('PY', t.today() + 10, 11) || ',' || t.state('PY', t.today() + 10, 12),
               'mine,mine,free', 'get_slots: booker sees own hours as mine');
end $$;
select t.throws($$select public.create_booking(t.id('PY'), t.today() + 10, 11, 1)$$, 'slot_taken',
                'even the same player cannot double-book the slot');

select t.login('B');
select t.eq(t.state('PY', t.today() + 10, 10), 'taken', 'get_slots: another player sees the hour as taken');
select t.throws($$select public.create_booking(t.id('PY'), t.today() + 10, 10, 2)$$, 'slot_taken', 'identical slot → slot_taken');
select t.throws($$select public.create_booking(t.id('PY'), t.today() + 10, 11, 3)$$, 'slot_taken', 'overlap, different length (11–14 vs 10–12) → slot_taken');
select t.throws($$select public.create_booking(t.id('PY'), t.today() + 10, 9, 2)$$,  'slot_taken', 'overlap from before (9–11 vs 10–12) → slot_taken');
select t.throws($$select public.create_booking(t.id('PY'), t.today() + 10, 8, 4)$$,  'slot_taken', 'overlap covering start (8–12 vs 10–12) → slot_taken');
do $$
declare r jsonb;
begin
  r := public.create_booking(t.id('PY'), t.today() + 10, 12, 1);
  perform t.ok(t.first_id(r) is not null, 'adjacent slot (12–13 right after 10–12) is fine');
  r := public.create_booking(t.id('PY'), t.today() + 10, 9, 1);
  perform t.ok(t.first_id(r) is not null, 'adjacent slot (9–10 right before 10–12) is fine');
end $$;

select t.anon();
select t.eq(t.state('PY', t.today() + 10, 10), 'taken', 'get_slots: anonymous sees taken, nothing else');

-- the constraint itself, bypassing every function (as table owner)
reset role;
select t.throws($$insert into public.bookings (pitch_id, venue_id, date, start_hour, hours, status, source, price_amd)
                  values (t.id('PY'), t.id('VY'), t.today() + 10, 11, 1, 'confirmed', 'manual', 0)$$,
                '%bookings_no_overlap%', 'raw INSERT of an overlapping row is rejected by the EXCLUDE constraint');
select t.throws($$insert into public.bookings (pitch_id, venue_id, date, start_hour, hours, status, source, price_amd)
                  values (t.id('PY'), t.id('VY'), t.today() + 11, 3, 1, 'confirmed', 'manual', 0),
                         (t.id('PY'), t.id('VY'), t.today() + 10, 26, 2, 'pending', 'manual', 0)$$,
                '%bookings_no_overlap%', 'EXCLUDE constraint compares real time: day+1 03:00 vs day hour 26–28');
select t.throws($$insert into public.bookings (pitch_id, venue_id, date, start_hour, hours, status, source, price_amd)
                  values (t.id('PY'), t.id('VY'), t.today() + 10, 20, 5, 'confirmed', 'manual', 0)$$,
                '%bookings_hours_check%', 'a game longer than 4 hours is rejected by a CHECK');

-- respond: only the venue's owner
select t.login('B');
select t.throws($$select public.respond_to_booking(t.id('bA'), true)$$, 'not_allowed', 'a player cannot respond to a booking');
select t.login('X');
select t.throws($$select public.respond_to_booking(t.id('bA'), true)$$, 'not_allowed', 'owner of ANOTHER venue cannot respond');
select t.anon();
select t.throws($$select public.respond_to_booking(t.id('bA'), true)$$, 'not_signed_in', 'anonymous respond → not_signed_in');

select t.login('Y');
select public.respond_to_booking(t.id('bA'), false);
reset role;
select t.eq((select status from public.bookings where id = t.id('bA')), 'declined', 'owner Y declined the request');
select t.login('Y');
select t.throws($$select public.respond_to_booking(t.id('bA'), true)$$, 'not_allowed', 'a declined request cannot be answered again');

-- declined → slot is free again
select t.login('B');
select t.eq(t.state('PY', t.today() + 10, 10), 'free', 'declined booking frees the slot in get_slots');
do $$
declare r jsonb;
begin
  r := public.create_booking(t.id('PY'), t.today() + 10, 10, 2);
  perform t.remember('bB', t.first_id(r));
  perform t.ok(t.first_id(r) is not null, 'player B can book the slot after A was declined');
end $$;
select t.login('Y');
select public.respond_to_booking(t.id('bB'), true);
select t.eq((select status from public.bookings where id = t.id('bB')), 'confirmed', 'owner Y accepted → confirmed');

-- cancelled → slot is free again
select t.login('B');
select t.eq(public.cancel_booking(t.id('bB'))::text, '1', 'player B cancels the confirmed booking');
select t.throws($$select public.cancel_booking(t.id('bB'))$$, 'not_allowed', 'cancelling twice → not_allowed');
select t.login('A');
select t.throws($$select public.cancel_booking(t.id('bB'))$$, 'not_found', 'player A cannot cancel B''s booking');
do $$
declare r jsonb;
begin
  r := public.create_booking(t.id('PY'), t.today() + 10, 10, 2);
  perform t.remember('bA2', t.first_id(r));
  perform t.ok(t.first_id(r) is not null, 'cancelled booking frees the slot: player A books it again');
end $$;
reset role;
