-- Who can read what, direct writes, and the 3-hour cancellation cut-off.
-- State at this point: A and B both hold bookings at venue Y; A also at venue X.

-- ── anonymous ───────────────────────────────────────────────────────────────
select t.anon();
select t.ok((select count(*) from public.venues) >= 8, 'anon reads published venues (seed + test venues)');
select t.eq((select count(*) from public.venues where not published)::text, '0', 'anon sees no unpublished venue');
select t.eq((select count(*) from public.pitches where venue_id = t.id('VH'))::text, '0', 'anon sees no pitch of an unpublished venue');
select t.ok((select count(*) from public.pitches) >= 14 and (select count(*) from public.price_rules) >= 20,
            'anon reads pitches and price rules of published venues');
select t.ok((select count(*) from public.get_slots(t.id('PX'), t.dow(0))) = 15, 'anon can call get_slots');
select t.eq((select count(*) from public.get_slots(t.id('PH'), t.dow(0)))::text, '0', 'get_slots of an unpublished venue is empty for anon');
select t.throws('select count(*) from public.bookings',        '%permission denied%', 'anon cannot select bookings');
select t.throws('select count(*) from public.booking_details', '%permission denied%', 'anon cannot select booking_details');
select t.throws('select count(*) from public.profiles',        '%permission denied%', 'anon cannot select profiles');
select t.throws($$insert into public.venues (owner_id, name, district) values (t.id('X'), 'x', 'Avan')$$,
                '%permission denied%', 'anon cannot insert venues');
select t.throws($$select * from private.pitch_slots(t.id('PX'), t.dow(0), t.id('A'))$$,
                '%permission denied%', 'anon cannot call internal helpers (no probing whose slot it is)');

-- ── players ─────────────────────────────────────────────────────────────────
select t.login('A');
select t.ok((select count(*) from public.bookings) > 0
            and (select count(*) from public.bookings where user_id is distinct from t.id('A')) = 0,
            'player A sees only own bookings');
select t.eq((select count(*) from public.bookings where id = t.id('bB'))::text, '0', 'player A cannot see player B''s booking');
select t.eq((select count(*) from public.booking_details where user_id is distinct from t.id('A'))::text, '0',
            'booking_details view applies the same RLS');
select t.eq((select string_agg(phone, ',') from public.profiles), '+37491000001', 'player A reads only own profile (no other phones)');
select t.eq((select count(*) from public.profiles where id = t.id('B'))::text, '0', 'player A cannot read player B''s profile / phone');
select t.eq((select count(*) from public.bookings where customer_phone <> '+37491000001')::text, '0',
            'player A sees no other customer phone through bookings');
select t.eq(t.state('PH', t.dow(0), 12), null, 'get_slots of an unpublished venue is empty for a player');

select t.throws($$insert into public.bookings (pitch_id, venue_id, user_id, date, start_hour, hours, status, source, price_amd)
                  values (t.id('PY'), t.id('VY'), t.id('A'), t.today() + 20, 10, 1, 'confirmed', 'app', 1)$$,
                '%permission denied%', 'client cannot INSERT into bookings directly');
select t.throws($$update public.bookings set status = 'confirmed', price_amd = 1 where user_id = t.id('A')$$,
                '%permission denied%', 'client cannot UPDATE bookings directly');
select t.throws($$delete from public.bookings where user_id = t.id('A')$$,
                '%permission denied%', 'client cannot DELETE bookings directly');
do $$
declare n int;
begin
  update public.profiles set full_name = 'hacked' where id = t.id('B');
  get diagnostics n = row_count;
  perform t.eq(n::text, '0', 'player A cannot update player B''s profile');
  update public.profiles set full_name = 'Player A.' where id = t.id('A');
  get diagnostics n = row_count;
  perform t.eq(n::text, '1', 'player A can update own name');
end $$;

select t.login('B');
select t.ok((select count(*) from public.bookings) > 0
            and (select count(*) from public.bookings where user_id is distinct from t.id('B')) = 0,
            'player B sees only own bookings');

-- ── owners ──────────────────────────────────────────────────────────────────
select t.login('Y');
select t.ok((select count(*) from public.bookings) > 0
            and (select count(*) from public.bookings where venue_id <> t.id('VY')) = 0,
            'owner Y sees bookings of own venue only');
select t.ok((select count(distinct user_id) from public.bookings) = 2, 'owner Y sees bookings of both players at the venue');
select t.eq((select customer_phone from public.bookings where id = t.id('bA2')), '+37491000001',
            'owner Y sees the phone of a customer of their venue');
select t.eq((select count(*) from public.profiles)::text, '1', 'owner Y still cannot read other profiles');

select t.login('X');
select t.ok((select count(*) from public.bookings) > 0
            and (select count(*) from public.bookings where venue_id <> t.id('VX')) = 0,
            'owner X sees bookings of own venue only (none of venue Y)');
select t.eq((select count(*) from public.booking_details where source = 'manual' and customer_phone = '+37499123456')::text, '1',
            'owner X sees own manual entries with customer phone');
select t.login('A');
select t.eq((select count(*) from public.bookings where source <> 'app')::text, '0', 'players never see manual entries or blocks');

-- a player keeps reading the venue of an existing booking after it is unpublished
reset role;
update public.venues set published = false where id = t.id('VY');
select t.login('A');
select t.eq((select venue_name || '|' || pitch_name from public.booking_details where id = t.id('bA2')),
            'Test Venue Y|Y main', 'booking_details still shows venue/pitch after the venue is unpublished');
select t.anon();
select t.eq((select count(*) from public.venues where id = t.id('VY'))::text, '0', 'anon no longer sees the unpublished venue');
reset role;
update public.venues set published = true where id = t.id('VY');

-- ── cancellation cut-off (3 hours) ──────────────────────────────────────────
select t.login('A');
do $$
declare r jsonb;
begin
  -- starts between 1 and 2 hours from now (PY is open around the clock)
  r := public.create_booking(t.id('PY'), t.today(), t.cur_hour() + 2, 1);
  perform t.remember('soon', t.first_id(r));
  r := public.create_booking(t.id('PY'), t.today() + 1, t.cur_hour() + 2, 1, 3);
  perform t.remember('later', t.first_id(r));
end $$;
select t.throws($$select public.cancel_booking(t.id('soon'))$$, 'too_late', 'cancel less than 3 h before start → too_late');
select t.eq((select status from public.bookings where id = t.id('soon')), 'pending', 'the too-late booking is unchanged');
select t.eq(public.cancel_booking(t.id('later'))::text, '1', 'cancel well ahead of start is allowed (single occurrence of a series)');
select t.eq((select count(*) from public.bookings
             where series_id = (select series_id from public.bookings where id = t.id('later')) and status = 'pending')::text,
            '2', 'cancelling one occurrence leaves the rest of the series');
select t.eq(public.cancel_booking(t.id('later'), true)::text, '2', 'whole-series cancel takes the remaining occurrences');
select t.throws($$select public.cancel_booking(t.id('later'), true)$$, 'too_late', 'whole-series cancel with nothing left to cancel → too_late');
select t.throws($$select public.cancel_booking(gen_random_uuid())$$, 'not_found', 'cancel of an unknown booking → not_found');
select t.anon();
select t.throws($$select public.cancel_booking(t.id('soon'))$$, 'not_signed_in', 'anonymous cancel → not_signed_in');
-- the owner is not bound by the cut-off
select t.login('Y');
select t.eq(public.owner_set_status(t.id('soon'), 'cancelled')::text, '1', 'owner can cancel inside the cut-off window');
reset role;
