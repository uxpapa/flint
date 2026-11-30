# Backend (Supabase / Postgres)

```
migrations/0001_init.sql   schema, RLS, RPC functions
seed.sql                   7 fictional demo venues + a placeholder demo owner
tests/run.sh               SQL test-suite against a throwaway local Postgres 16
```

The client contract (tables, RPCs, JSON shapes, error codes) is in
`app/src/data/supabase-rows.md`.

## Set up a project

1. Create a project at supabase.com (any region; Postgres 15 or newer).
2. Apply the schema, then the demo data — either
   - **SQL editor:** paste and run `migrations/0001_init.sql`, then `seed.sql`; or
   - **CLI:** `supabase link --project-ref <ref>` and `supabase db push`
     (run from the repo root), then run `seed.sql` in the SQL editor.
     Locally, `supabase start` / `supabase db reset` apply both automatically.
3. Put the project URL and the **anon** key into the app's env
   (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, or whatever names the app uses).
   Never ship the service-role key.

## Phone OTP sign-in

Dashboard → Authentication → Sign In / Providers → **Phone**: enable it and
configure an SMS provider (Twilio, MessageBird, Vonage, …) that delivers to
Armenia (+374). For development you can add *test phone numbers* with fixed
codes on the same screen, so no SMS is sent.

A `profiles` row is created automatically for every new auth user (trigger
`on_auth_user_created`); the phone is stored in E.164 (`+374…`).

### Managing the demo venues

The seeded owner (`+37455000001`) is a placeholder row, not an account that was
created through the Auth API — signing in as it is not guaranteed to work.
Sign in with your own number once, then hand the demo venues to yourself:

```sql
update public.profiles set is_owner = true where phone = '+374XXXXXXXX';
update public.venues
   set owner_id = (select id from public.profiles where phone = '+374XXXXXXXX')
 where owner_id = 'd0000000-0000-4000-8000-000000000001';
```

## Run the tests locally

Needs only the Postgres 16 server binaries (no Docker, no Supabase CLI):

```sh
supabase/tests/run.sh                 # PG_BIN=/path/to/pg/bin to override
```

The script creates a temporary cluster (as the `postgres` OS user when run as
root), loads `tests/00_supabase_stub.sql` (roles `anon` / `authenticated` /
`service_role`, `auth.users`, `auth.uid()`, Supabase's default grants), applies
the **unmodified** migration, loads the seed twice (it must be re-runnable) and
runs `tests/0N_*.sql`. Tests impersonate users the way PostgREST does —
`SET ROLE` plus `request.jwt.claim.sub`. Every assertion prints `PASS: …`; the
first failure raises and stops the run with a non-zero exit code.

## Design notes

- **No double booking:** `bookings.period` is a generated `tstzrange` built from
  `date + start_hour + hours` at +04:00, guarded by
  `EXCLUDE USING gist (pitch_id WITH =, period WITH &&) WHERE status IN ('pending','confirmed')`.
  Because real instants are compared, "Friday hour 25" and "Saturday 01:00" collide as they should.
- **Clients never write `bookings`.** They have `SELECT` only (RLS: own bookings,
  or bookings of a venue they own). All writes go through `SECURITY DEFINER`
  functions that compute the price and validate on the server.
- **Phones:** `profiles` is readable only by its owner. A venue owner sees a
  customer's phone solely through `bookings.customer_phone` of their own venue.
- Internal helpers live in schema `private`, which the API does not expose.

## Contract test with the app

`tests/live.sh` starts a throwaway Postgres plus PostgREST (the REST layer Supabase itself runs), applies the
migration and seed, and runs the app's Supabase adapter through a full owner and player journey
(`app/src/data/supabase.live.test.ts`). It needs a PostgREST binary
(https://github.com/PostgREST/postgrest/releases):

```bash
POSTGREST_BIN=/path/to/postgrest supabase/tests/live.sh
```

It does not cover Supabase Auth (SMS codes) — users are impersonated with locally signed tokens.
