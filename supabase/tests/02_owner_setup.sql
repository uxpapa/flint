-- Fixtures are created THROUGH the API surface as venue owners, so this file
-- also tests the owner-side RLS policies.

select t.login('X');
update public.profiles set is_owner = true where id = t.id('X');

insert into public.venues (id, owner_id, name, district, address, phone, auto_confirm, published) values
  (t.id('VX'), t.id('X'), 'Test Venue X', 'Avan', '1 Test St', '+37410000001', true, true),
  (t.id('VH'), t.id('X'), 'Hidden Venue', 'Avan', '2 Test St', '+37410000002', true, false);

-- Mon–Thu 09–24, Fri/Sat 09–26 (02:00), Sunday closed
insert into public.pitches (id, venue_id, name, format, surface, cover, base_price_amd, hours) values
  (t.id('PX'), t.id('VX'), 'X main', '7x7', 'artificial', 'outdoor', 12000,
   '[{"open":9,"close":24},{"open":9,"close":24},{"open":9,"close":24},{"open":9,"close":24},
     {"open":9,"close":26},{"open":9,"close":26},null]'),
  (t.id('PH'), t.id('VH'), 'Hidden pitch', '5x5', 'artificial', 'indoor', 9000,
   '[{"open":9,"close":24},{"open":9,"close":24},{"open":9,"close":24},{"open":9,"close":24},
     {"open":9,"close":24},{"open":9,"close":24},{"open":9,"close":24}]');

insert into public.price_rules (pitch_id, days, from_hour, to_hour, price_amd, sort_order) values
  (t.id('PX'), '{0,1,2,3,4,5,6}', 18, 24, 18000, 0),   -- every evening
  (t.id('PX'), '{5,6}',            9, 26, 22000, 1),   -- weekend, all day (later rule wins)
  (t.id('PX'), '{4}',             22, 26, 25000, 2);   -- Friday night incl. after midnight
select t.ok(true, 'owner X created venues, pitches and price rules through RLS');

select t.throws($$insert into public.pitches (venue_id, name, format, surface, cover, base_price_amd, hours)
                  values (t.id('VX'), 'bad', '5x5', 'artificial', 'indoor', 1, '[null,null]')$$,
                '%check constraint%', 'pitch hours must be a 7-entry array');
select t.throws($$insert into public.pitches (venue_id, name, format, surface, cover, base_price_amd, hours)
                  values (t.id('VX'), 'bad', '5x5', 'artificial', 'indoor', 1,
                          '[{"open":9,"close":31},null,null,null,null,null,null]')$$,
                '%check constraint%', 'pitch hours: close may not exceed 30');
select t.throws($$insert into public.venues (owner_id, name, district) values (t.id('Y'), 'Not mine', 'Avan')$$,
                '%row-level security%', 'owner X cannot create a venue owned by someone else');
select t.throws($$update public.profiles set phone = '+37400000000' where id = t.id('X')$$,
                '%permission denied%', 'a user cannot change the phone in their profile');

select t.login('Y');
insert into public.venues (id, owner_id, name, district, address, phone, auto_confirm, published) values
  (t.id('VY'), t.id('Y'), 'Test Venue Y', 'Nubarashen', '3 Test St', '+37410000003', false, true);
-- open around the clock (00–30) so time-of-day never breaks the tests
insert into public.pitches (id, venue_id, name, format, surface, cover, base_price_amd, hours)
select t.id('PY'), t.id('VY'), 'Y main', '5x5', 'parquet', 'indoor', 10000,
       jsonb_agg(jsonb_build_object('open', 0, 'close', 30)) from generate_series(1, 7);

-- Y tries to tamper with X's venue
select t.throws($$insert into public.pitches (venue_id, name, format, surface, cover, base_price_amd, hours)
                  select t.id('VX'), 'intruder', format, surface, cover, 1, hours from public.pitches where id = t.id('PY')$$,
                '%row-level security%', 'owner Y cannot add a pitch to X''s venue');
select t.throws($$insert into public.price_rules (pitch_id, days, from_hour, to_hour, price_amd)
                  values (t.id('PX'), '{0}', 9, 10, 1)$$,
                '%row-level security%', 'owner Y cannot add a price rule to X''s pitch');
do $$
declare n int;
begin
  update public.venues set name = 'hacked' where id = t.id('VX');
  get diagnostics n = row_count;
  perform t.eq(n::text, '0', 'owner Y cannot update X''s venue');
  update public.pitches set base_price_amd = 1 where id = t.id('PX');
  get diagnostics n = row_count;
  perform t.eq(n::text, '0', 'owner Y cannot update X''s pitch');
  delete from public.price_rules where pitch_id = t.id('PX');
  get diagnostics n = row_count;
  perform t.eq(n::text, '0', 'owner Y cannot delete X''s price rules');
  perform t.eq((select count(*) from public.venues where id = t.id('VH'))::text, '0',
               'owner Y cannot see X''s unpublished venue');
end $$;

select t.login('X');
select t.eq((select count(*) from public.venues where id = t.id('VH'))::text, '1',
            'owner X sees their own unpublished venue');
reset role;
