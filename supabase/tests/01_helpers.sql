-- Test helpers (schema t) and test users. Runs after migration + seed.

create schema t;

create table t.ids (name text primary key, id uuid not null);

create function t.id(p_name text) returns uuid language plpgsql stable as $$
declare v uuid;
begin
  select id into v from t.ids where name = p_name;
  if v is null then raise exception 'unknown test id %', p_name; end if;
  return v;
end $$;

-- Impersonation, the way PostgREST does it: switch role + set the JWT claim.
create function t.login(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', t.id(p_name)::text, false);
  perform set_config('role', 'authenticated', false);
end $$;

create function t.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('role', 'anon', false);
end $$;

create function t.ok(p_cond boolean, p_name text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAIL: %', p_name; end if;
  raise notice 'PASS: %', p_name;
end $$;

create function t.eq(p_got text, p_want text, p_name text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception 'FAIL: % — got %, want %', p_name, coalesce(p_got, '<null>'), coalesce(p_want, '<null>');
  end if;
  raise notice 'PASS: %', p_name;
end $$;

-- The statement must fail with an error message LIKE p_expect.
create function t.throws(p_sql text, p_expect text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_expect then
      raise notice 'PASS: %', p_name;
      return;
    end if;
    raise exception 'FAIL: % — expected error like "%", got "%"', p_name, p_expect, sqlerrm;
  end;
  raise exception 'FAIL: % — expected error like "%", but the statement succeeded', p_name, p_expect;
end $$;

-- Yerevan "today" + n days, and the first date with weekday p_dow (0 = Monday)
-- that is at least p_min_days ahead.
create function t.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Yerevan')::date
$$;
create function t.cur_hour() returns int language sql stable as $$
  select extract(hour from now() at time zone 'Asia/Yerevan')::int
$$;
create function t.dow(p_dow int, p_min_days int default 7) returns date language sql stable as $$
  select d::date from generate_series(t.today() + p_min_days, t.today() + p_min_days + 6, interval '1 day') d
  where extract(isodow from d)::int - 1 = p_dow
$$;
create function t.price(p_pitch text, p_date date, p_hour int) returns int language sql stable as $$
  select price_amd from public.get_slots(t.id(p_pitch), p_date) where hour = p_hour
$$;
create function t.state(p_pitch text, p_date date, p_hour int) returns text language sql stable as $$
  select state from public.get_slots(t.id(p_pitch), p_date) where hour = p_hour
$$;

grant usage on schema t to anon, authenticated;
grant select on t.ids to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- ── Users: two players, two owners ──────────────────────────────────────────
insert into t.ids values
  ('A',  '11111111-0000-4000-8000-00000000000a'),   -- player A
  ('B',  '11111111-0000-4000-8000-00000000000b'),   -- player B
  ('X',  '11111111-0000-4000-8000-00000000000c'),   -- owner of venue VX
  ('Y',  '11111111-0000-4000-8000-00000000000d'),   -- owner of venue VY
  ('VX', '22222222-0000-4000-8000-000000000001'),
  ('VY', '22222222-0000-4000-8000-000000000002'),
  ('VH', '22222222-0000-4000-8000-000000000003'),   -- unpublished venue of X
  ('PX', '33333333-0000-4000-8000-000000000001'),
  ('PY', '33333333-0000-4000-8000-000000000002'),
  ('PH', '33333333-0000-4000-8000-000000000003'),
  ('seed_pitch_a', 'b0000000-0000-4000-8000-000000000101'),
  ('seed_yard',    'b0000000-0000-4000-8000-000000000701');

-- Supabase stores phones without "+"; the trigger must create E.164 profiles.
insert into auth.users (id, phone, raw_user_meta_data) values
  (t.id('A'), '37491000001', '{"full_name":"Player A"}'),
  (t.id('B'), '37491000002', '{"full_name":"Player B"}'),
  (t.id('X'), '37491000003', '{"full_name":"Owner X"}'),
  (t.id('Y'), '37491000004', null);

select t.eq((select count(*) from public.profiles where id in (t.id('A'), t.id('B'), t.id('X'), t.id('Y')))::text,
            '4', 'trigger: profile row created for every new auth user');
select t.eq((select phone || '|' || full_name from public.profiles where id = t.id('A')),
            '+37491000001|Player A', 'trigger: phone normalised to E.164, name taken from metadata');

-- lets a test running as any role stash an id for later blocks
create function t.remember(p_name text, p_id uuid) returns void
language sql security definer set search_path = t, pg_temp as $$
  insert into t.ids values (p_name, p_id) on conflict (name) do update set id = excluded.id
$$;
grant execute on function t.remember(text, uuid) to anon, authenticated;

-- first created booking id of a create_booking / create_manual_booking result
create function t.first_id(p_result jsonb) returns uuid language sql immutable as $$
  select (p_result -> 'created' -> 0 ->> 'id')::uuid
$$;
grant execute on function t.first_id(jsonb) to anon, authenticated;
