# Dasht — tech stack and build plan

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Mobile app | **Expo SDK 58 / React Native 0.88, TypeScript** | One codebase for iOS and Android, native UI, over-the-air updates. Store builds in the cloud via EAS — no Mac needed for iOS. |
| Navigation | Expo Router (file-based) | Deep links per venue/booking for free — needed for "share with the team". |
| Server state | TanStack Query | Caching, refetch on focus, optimistic UI without custom plumbing. |
| Backend | **Supabase** (Postgres, Auth, Row Level Security, Realtime) | No server to run for the MVP. Postgres makes double booking *impossible* (exclusion constraint) rather than "unlikely". |
| Auth | Phone number + SMS code (Supabase Auth) | The norm in Armenia; venues need a reachable phone number anyway. Sign-in is deferred until the first booking. |
| Business rules | Postgres functions (RPC) | Price, opening hours and conflicts are decided on the server — a modified client cannot book at the wrong price. |
| Languages | hy / ru / en, own lightweight i18n | Three dictionaries, type-checked keys; no library needed at this size. |
| Payments (later) | Bank vPOS (ArCa/Visa/Mastercard) + Idram/Telcell via Supabase Edge Functions | Not in the MVP. |
| Push (later) | Expo Notifications | Not in the MVP. |
| Tests | Vitest (booking/pricing logic), SQL tests on local Postgres (constraints + security rules), Playwright (screens in the web build) | |

**Why not Flutter / native / a custom backend?** Flutter is an equally valid choice; React Native wins here on hiring pool in Yerevan and on sharing code with a later web calendar for venues. Two native apps double the cost of an MVP. A custom backend adds weeks without adding anything Supabase does not already give at this scale; the schema is plain Postgres, so moving off Supabase later is possible.

### Architecture in one picture

```
 screens (Expo Router)
        │  hooks (TanStack Query)
        ▼
   Repository interface ──────────────┐
        │                             │
   demo store (on device)        Supabase adapter
   seeded, works offline         RPC + RLS-protected tables
                                      │
                                 Postgres: venues, pitches, price_rules,
                                 bookings (EXCLUDE constraint on pitch × time)
```

The app runs in **demo mode** when no Supabase keys are configured: same screens, same rules, data on the device. This is what lets you put it on a phone and show it to venue owners before any backend account exists.

### Decisions I made that you may want to reverse

1. **One app with two modes** rather than a separate "Dasht for Business" app. Cheaper, one store listing; owners are also players. Split later if the owner side grows.
2. **Whole hours only**, bookings of 1–3 h. Matches how pitches are rented. 90-minute slots would need a different grid.
3. **Cancellation cut-off of 3 hours**, the same for every venue. Should become a venue setting.
4. **Request → confirm by default**, auto-confirm opt-in per venue.
5. **No prices in USD/RUB, AMD only.**

## Build plan for this session

| # | Block | Output |
|---|---|---|
| 1 | Research, concept, scope, stack | `docs/PRODUCT.md`, this file |
| 2 | Foundations | Expo project, design tokens, i18n (hy/ru/en), domain model, repository contract |
| 3 | Booking engine | Slot/price/conflict/series logic with unit tests |
| 4 | Demo data source | Seeded fictional Yerevan venues, persisted on device |
| 5 | Database | Supabase migration, security rules, RPCs, seed, SQL tests on local Postgres |
| 6 | Player flow | Explore + filters → venue → slots → sign-in → confirm → my bookings → share/split → cancel |
| 7 | Owner flow | Become owner → venue → pitches → hours/prices → day calendar → requests → manual booking/block |
| 8 | Supabase adapter | Same contract against the real backend |
| 9 | Verification | Typecheck, lint, unit tests, SQL tests, adapter contract test, click-through of both flows in the web build with screenshots |
| 10 | Handover | README: run on your phone, connect Supabase, what is and is not verified, next steps |

## What you need to do afterwards (cannot be done from here)

1. Create a Supabase project, apply `supabase/migrations`, add the two keys to `app/.env`.
2. Choose an SMS provider for login codes (Supabase supports Twilio, MessageBird, Vonage; check delivery and price to +374 numbers).
3. Apple Developer (99 USD/yr) and Google Play (25 USD once) accounts, then `eas build`.
4. Legal: entity, terms of use, privacy policy (phone numbers are personal data).
5. Sign the first 10 venues by hand — the product does not start working before that.
