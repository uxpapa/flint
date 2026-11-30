# Supabase contract (matches `supabase/migrations/0001_init.sql`)

All names are snake_case exactly as below. Dates are `YYYY-MM-DD` strings
(business date, Yerevan), timestamps ISO-8601, ids uuid strings, money integer AMD.
Weekday index 0 = Monday … 6 = Sunday. Hours are integers and may exceed 24.

## Tables (PostgREST)

### `profiles` — select: own row only · update: own row, columns `full_name`, `is_owner` only
| column | type | notes |
|---|---|---|
| `id` | uuid | = auth user id |
| `phone` | text | E.164 `+374…`, maintained from auth; not client-writable |
| `full_name` | text | default `''` |
| `is_owner` | boolean | UI flag only; not required by any policy |
| `created_at` | timestamptz | |

Row is created by a trigger at sign-up; never insert. `getProfile` = `from('profiles').select('*').eq('id', uid).maybeSingle()`.

### `venues` — select: anyone if `published`; owner always; a player with a booking there · insert/update/delete: `owner_id = auth.uid()`
| column | type | notes |
|---|---|---|
| `id` | uuid | default generated |
| `owner_id` | uuid | must be your own id on insert |
| `name` | text | non-empty |
| `district` | text | one of `DISTRICTS` |
| `address` | text | default `''` |
| `lat`, `lng` | double precision \| null | |
| `phone` | text | public venue phone |
| `description` | text | |
| `amenities` | text[] | subset of the `Amenity` values |
| `auto_confirm` | boolean | default false |
| `published` | boolean | default false |
| `created_at` | timestamptz | |

### `pitches` — select: anyone if `active` and venue published; owner always · write: venue owner
| column | type | notes |
|---|---|---|
| `id` | uuid | |
| `venue_id` | uuid | |
| `name` | text | |
| `format` | text | `5x5` `6x6` `7x7` `8x8` `11x11` |
| `surface` | text | `artificial` `parquet` `rubber` `natural` |
| `cover` | text | `indoor` `covered` `outdoor` |
| `base_price_amd` | integer | |
| `hours` | jsonb | array of exactly 7: `{"open":int,"close":int}` or `null`; `0 ≤ open ≤ 23`, `open < close ≤ 30` |
| `active` | boolean | default true |
| `created_at` | timestamptz | |

### `price_rules` — select: whenever the pitch is visible · write: venue owner
| column | type | notes |
|---|---|---|
| `id` | uuid | |
| `pitch_id` | uuid | |
| `days` | smallint[] | weekdays 0..6 |
| `from_hour` | integer | 0..29, inclusive |
| `to_hour` | integer | 1..30, exclusive, `> from_hour` |
| `price_amd` | integer | |
| `sort_order` | integer | **write the array index here** — when several rules match, the highest `sort_order` wins ("last matching rule") |
| `created_at` | timestamptz | |

A rule matches hour `h` of business date `d` when `weekday(d) ∈ days` and `from_hour <= h < to_hour`
(`h` is the business hour, so hour 25 of a Friday uses Friday rules).

`getVenue` / `listMyVenues`: `from('venues').select('*, pitches(*, price_rules(*))')`
(sort `price_rules` by `sort_order` client-side or with `.order('sort_order', { referencedTable: 'pitches.price_rules' })`).
`savePitch`: upsert the pitch, then delete its `price_rules` and insert the new list with `sort_order = index`.

### `bookings` — select only (authenticated): `user_id = auth.uid()` or venue owned by caller. **No insert/update/delete — use the RPCs.**
| column | type | notes |
|---|---|---|
| `id` | uuid | |
| `pitch_id`, `venue_id` | uuid | |
| `user_id` | uuid \| null | null for `manual` / `block` |
| `date` | date | business date |
| `start_hour` | integer | 0..29 |
| `hours` | integer | 1..4 (`block`: 1..24) |
| `status` | text | `pending` `confirmed` `declined` `cancelled` `no_show` |
| `source` | text | `app` `manual` `block` |
| `price_amd` | integer | total for all hours; 0 for blocks |
| `customer_name`, `customer_phone`, `note` | text | `''` when absent |
| `series_id` | uuid \| null | |
| `created_at` | timestamptz | |
| `period` | tstzrange | internal; do not select |

### `booking_details` (view) — **read bookings from here**; same visibility as `bookings`
Booking row = every `bookings` column above except `period`, plus:

| column | type |
|---|---|
| `starts_at`, `ends_at` | timestamptz (real instants) |
| `venue_name`, `pitch_name`, `venue_address`, `venue_phone` | text |

This is also the shape of each element of `created` returned by the booking RPCs.

- `listMyBookings`: `.from('booking_details').select('*').eq('user_id', uid)`
- `getBooking`: `.eq('id', id).single()`
- `listVenueBookings`: `.eq('venue_id', v).gte('date', from).lte('date', to)`
- `listPendingRequests`: `.eq('status', 'pending').in('venue_id', myVenueIds)` (without the venue filter an owner would also get their own requests made as a player)

## RPC (`supabase.rpc(name, args)`)

Argument names are exact. Arguments shown with `=` are optional.

| function | args | returns | callable by |
|---|---|---|---|
| `get_slots` | `p_pitch_id` uuid, `p_date` date | rows `{hour: int, price_amd: int, state: 'free'\|'taken'\|'past'\|'mine'}` ordered by `hour` | anon, authenticated |
| `list_venues` | `p_district = null`, `p_format = null`, `p_cover = null`, `p_date = null`, `p_hour = null`, `p_query = null` | JSON array, see below | anon, authenticated |
| `create_booking` | `p_pitch_id`, `p_date`, `p_start_hour` int, `p_hours` int (1..4), `p_weeks = 1` (1..12), `p_note = ''` | `{created: BookingRow[], skipped_dates: string[]}` | authenticated |
| `cancel_booking` | `p_id` uuid, `p_whole_series = false` | integer — rows cancelled | authenticated |
| `respond_to_booking` | `p_id` uuid, `p_accept` boolean | void (null) | venue owner |
| `create_manual_booking` | `p_pitch_id`, `p_date`, `p_start_hour`, `p_hours`, `p_weeks = 1` (1..26), `p_source = 'manual'` (`'manual'`\|`'block'`), `p_customer_name = ''`, `p_customer_phone = ''`, `p_note = ''` | `{created: BookingRow[], skipped_dates: string[]}` | venue owner |
| `owner_set_status` | `p_id` uuid, `p_status` `'cancelled'`\|`'no_show'`, `p_whole_series = false` | integer — rows changed | venue owner |

### `get_slots`
One row per opening hour of that business date (`open … close-1`, so hours ≥ 24 appear on late days);
empty array when the pitch is closed that day, inactive, or its venue unpublished (the owner still sees it).
`past` = slot start ≤ now. Otherwise `mine` = held by the caller's pending/confirmed booking,
`taken` = held by someone else, a manual entry or a block. `price_amd` is per hour.

### `list_venues`
```jsonc
[
  {
    "venue": {
      /* venues row */ "id": "…", "owner_id": "…", "name": "…", "district": "…", "address": "…",
      "lat": 40.1, "lng": 44.5, "phone": "…", "description": "…", "amenities": ["parking"],
      "auto_confirm": true, "published": true, "created_at": "…",
      "pitches": [
        { /* pitches row */ "id": "…", "venue_id": "…", "name": "…", "format": "5x5", "surface": "artificial",
          "cover": "covered", "base_price_amd": 15000, "hours": [{"open":9,"close":24}, …7], "active": true,
          "created_at": "…",
          "price_rules": [ { /* price_rules row */ "id": "…", "pitch_id": "…", "days": [0,1,2,3,4],
                             "from_hour": 18, "to_hour": 24, "price_amd": 21000, "sort_order": 0, "created_at": "…" } ] }
      ]
    },
    "min_price_amd": 15000,
    "max_price_amd": 25000,
    "free_hours": [9, 10, 11]        // null when p_date is null
  }
]
```
Sorted by venue name. Only published venues; `venue.pitches` = all active pitches (rules ordered by `sort_order`).
A venue is returned when at least one active pitch matches `p_format`/`p_cover`; with `p_date` it must also have
a free hour that day (exactly `p_hour` if given; `p_hour` without `p_date` is ignored).
`min/max_price_amd` and `free_hours` are computed over the matching pitches (base price and all rule prices).
`p_query` is a case-insensitive substring match on name + address + district.

### `create_booking` / `create_manual_booking`
- Occurrences are `p_date`, `p_date + 7`, … (`p_weeks` of them). All created rows share a `series_id` when `p_weeks > 1`, else `series_id` is null.
- An occurrence that is closed or taken is skipped and its date is listed in `skipped_dates`.
  If the **first** occurrence fails, nothing is created and the error is `in_past`, `closed` or `slot_taken` (checked in that order).
- `created` is ordered by `date`.
- `create_booking`: status `confirmed` if `venues.auto_confirm` else `pending`; `source = 'app'`; price = sum of the hourly prices; `customer_name`/`customer_phone` copied from the caller's profile.
- `create_manual_booking`: status `confirmed`, `user_id` null. `manual`: 1..4 h, opening hours enforced, priced by the rules. `block`: 1..24 h, price 0, opening hours ignored, customer fields stored as `''`.

### `cancel_booking`
Caller's own booking, status `pending`/`confirmed`, starting at least 3 hours from now.
With `p_whole_series` and a series booking: cancels every occurrence of the series that is still
pending/confirmed and ≥ 3 h away; `too_late` only if none qualifies.

### `respond_to_booking`
`pending` → `confirmed` (`p_accept = true`) or `declined`. One booking per call (a pending series is answered occurrence by occurrence).

### `owner_set_status`
- `cancelled`: booking must be `pending`/`confirmed`; no cut-off for owners. With `p_whole_series`, also cancels the series' occurrences that have not started yet.
- `no_show`: only a `confirmed`, non-block booking that has already started; `p_whole_series` is ignored.

## Errors

RPC failures arrive as `error.code === 'P0001'` with **`error.message` equal to exactly one of**:

| message | meaning | raised by |
|---|---|---|
| `not_signed_in` | no session | every write RPC |
| `not_allowed` | not the venue owner, or the booking is not in a state that allows the action | `respond_to_booking`, `create_manual_booking`, `owner_set_status`, `cancel_booking` (already cancelled/declined) |
| `not_found` | pitch missing/inactive/unpublished; booking is not the caller's | `create_booking`, `cancel_booking` |
| `invalid_input` | argument out of range (hours, weeks, start hour, source, status) → map to `unknown` | all |
| `slot_taken` | first occurrence overlaps a pending/confirmed booking or block | `create_booking`, `create_manual_booking` |
| `closed` | first occurrence outside opening hours | same |
| `in_past` | first occurrence starts at or before now | same |
| `too_late` | less than 3 hours before start | `cancel_booking` |

Anything else (e.g. code `42501` "permission denied" / "row-level security" on a direct table write) → `unknown` / `not_allowed`.

## Auth
Phone OTP: `signInWithOtp({ phone })` → `verifyOtp({ phone, token, type: 'sms' })`. The `profiles` row already exists after verification.
