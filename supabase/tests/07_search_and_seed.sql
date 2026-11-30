-- list_venues and a sanity check of the seed data.
select t.anon();

select t.eq(jsonb_array_length(public.list_venues())::text, '9', 'list_venues(): 7 seed + 2 published test venues');
select t.eq((select string_agg(e -> 'venue' ->> 'name', ',') from jsonb_array_elements(public.list_venues(p_district => 'Avan')) e),
            'Test Venue X', 'list_venues: district filter (unpublished venue excluded)');
select t.eq((select concat_ws('|', e ->> 'min_price_amd', e ->> 'max_price_amd', e ->> 'free_hours',
                              jsonb_array_length(e -> 'venue' -> 'pitches'),
                              jsonb_array_length(e -> 'venue' -> 'pitches' -> 0 -> 'price_rules'))
             from jsonb_array_elements(public.list_venues(p_district => 'Avan')) e),
            '12000|25000|1|3', 'list_venues: min/max price, nested pitches + price_rules, free_hours null without a date');
select t.eq(jsonb_array_length(public.list_venues(p_query => '  pomegranate '))::text, '1', 'list_venues: text query (case-insensitive, trimmed)');
select t.eq(jsonb_array_length(public.list_venues(p_format => '11x11'))::text, '1', 'list_venues: format filter');
select t.eq(jsonb_array_length(public.list_venues(p_cover => 'indoor', p_district => 'Arabkir'))::text, '1', 'list_venues: cover + district filter');
select t.eq((select e -> 'free_hours' ->> 0 || '..' || (e -> 'free_hours' ->> -1)
             from jsonb_array_elements(public.list_venues(p_district => 'Avan', p_date => t.dow(4, 42))) e),
            '9..25', 'list_venues: free_hours for a date (Friday 9..25)');
select t.eq(jsonb_array_length(public.list_venues(p_district => 'Avan', p_date => t.dow(6, 42)))::text, '0',
            'list_venues: venue closed on that date is filtered out');
-- t.today()+10 on PY: 9–13 are booked (see 04), 14 is free
select t.eq(jsonb_array_length(public.list_venues(p_district => 'Nubarashen', p_date => t.today() + 10, p_hour => 11))::text, '0',
            'list_venues: date + hour filter excludes a venue whose hour is taken');
select t.eq(jsonb_array_length(public.list_venues(p_district => 'Nubarashen', p_date => t.today() + 10, p_hour => 14))::text, '1',
            'list_venues: date + hour filter keeps a venue whose hour is free');

-- seed
reset role;
select t.ok((select count(*) from public.venues where name like '%(demo)') between 6 and 8, 'seed: 6–8 demo venues');
select t.ok((select count(distinct district) from public.venues where name like '%(demo)') >= 6, 'seed: venues are spread over districts');
select t.ok((select bool_and(n between 1 and 3) from (select count(*) n from public.pitches p join public.venues v on v.id = p.venue_id
                                                       where v.name like '%(demo)' group by v.id) s), 'seed: 1–3 pitches per venue');
select t.ok((select bool_and(base_price_amd between 12000 and 18000) from public.pitches p join public.venues v on v.id = p.venue_id
             where v.name like '%(demo)'), 'seed: base prices 12,000–18,000 AMD');
select t.ok((select bool_and(r.price_amd between 18000 and 28000) and count(*) > 0 from public.price_rules r
             join public.pitches p on p.id = r.pitch_id join public.venues v on v.id = p.venue_id where v.name like '%(demo)'),
            'seed: rule prices 18,000–28,000 AMD');
select t.eq((select full_name || '|' || is_owner || '|' || phone from public.profiles where id = 'd0000000-0000-4000-8000-000000000001'),
            'Demo Owner|true|+37455000001', 'seed: demo owner profile');
select t.anon();
select t.eq(concat_ws(',', t.price('seed_pitch_a', t.dow(1), 10), t.price('seed_pitch_a', t.dow(1), 20),
                           t.price('seed_pitch_a', t.dow(5), 12), t.price('seed_pitch_a', t.dow(4), 25)),
            '15000,21000,23000,25000', 'seed: Apricot Pitch A — base / evening / weekend / Friday-night prices');
select t.eq((select count(*) from public.get_slots(t.id('seed_yard'), t.dow(0)))::text, '0', 'seed: Seven Springs yard is closed on Mondays');
reset role;
