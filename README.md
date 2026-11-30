# Dasht

Find and book a football pitch in Yerevan; run your pitch's calendar from your phone.
*Dasht (դաշտ, "pitch") is a working name.*

| | |
|---|---|
| [docs/PRODUCT.md](docs/PRODUCT.md) | Problem, competitor research, sharpened concept, MVP scope, monetisation path |
| [docs/PLAN.md](docs/PLAN.md) | Tech stack, architecture, decisions, what is left for you to do |
| [app/](app) | The mobile app (Expo / React Native, iOS + Android + web) |
| [supabase/](supabase) | Database schema, security rules, booking functions, seed data, tests |
| [app/e2e/screens/](app/e2e/screens) | Screenshots of every step of both flows |

## Try it on your phone (5 minutes, no accounts)

The app runs in **demo mode** when no backend is configured: eight invented venues, bookings stored on the phone.

```bash
cd app
```

```bash
npm install
```

```bash
npx expo start
```

Install **Expo Go** on your phone and scan the QR code. Press `w` in the terminal for the browser version.

In demo mode any Armenian number works and the SMS code is always `1234`.
To see the venue side: Profile → *I manage a venue* → My venue → *Try with a sample venue*.
A good demo for a venue owner: book at "Arabkir Fives" as a player, switch to venue mode, and the request is waiting in the calendar.

## What works

**Player:** browse without an account · filter by day, hour, district, size, indoor/outdoor · live availability with peak prices · book 1–3 hours · sign in by phone only when booking · repeat weekly for 4/8/12 weeks (taken weeks are skipped and reported) · my games · cancel one game or the rest of a series until 3 h before · per-person cost and a ready message for the team chat.

**Venue owner:** venue profile · pitches · opening hours per weekday, including after midnight · base price plus price rules by day and hour · day calendar per pitch · requests with confirm/decline, or auto-confirm · phone and walk-in bookings · weekly regulars (up to 26 weeks) · blocked time · no-show.

Armenian, Russian and English. Light and dark mode.

## How it was verified

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` (in `app/`) | clean |
| Lint | `npm run lint` | clean |
| Booking rules + demo store | `npm test` | 25 tests pass |
| Database: constraints, security rules, functions | `supabase/tests/run.sh` | 168 assertions pass on Postgres 16 |
| App ↔ database contract | `supabase/tests/live.sh` | The app's Supabase adapter runs both journeys against the real schema through PostgREST |
| Both flows in a browser | `node e2e/flow.mjs` (with `npx expo start --web` running) | 14 steps pass, no console errors |
| Native bundles | `npx expo export --platform ios --platform android` | both compile |

**Not verified — needs you:**

- The app has not been run on a physical iPhone or Android device, only as a web build and as compiled native bundles.
- SMS login against real Supabase Auth (needs a project and an SMS provider). Everything behind the login is covered by the contract test.
- Store builds (`eas build`) need Apple and Google developer accounts.
- Armenian and Russian texts were written by an AI. Have a native speaker read them before anyone outside sees them.

## Connect the real backend

1. Create a project at supabase.com and follow [supabase/README.md](supabase/README.md) (apply the migration, enable phone login).
2. Copy `app/.env.example` to `app/.env` and fill in the two values.
3. Restart `npx expo start`. The "Demo" badge disappears.

## Known gaps, in the order I would close them

1. **Push notifications** — an owner who misses a request is the main way this product fails. Until then the calendar tab polls every 30 s while open.
2. **Photos** of venues.
3. **Map view** and "near me".
4. **Venue cancellation policy** as a setting (now fixed at 3 hours).
5. **Reminder** the day before, with one-tap "we are not coming".
6. **Payments and real split** — the first paid feature; see `docs/PRODUCT.md`.
