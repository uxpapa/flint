# Dasht — product concept and MVP scope

*Working name: **Dasht** (դաշտ, "pitch"). Placeholder until you pick a brand.*

## 1. The problem

Playing football with friends once a week in Yerevan means:

1. **No overview.** You only know the pitches you already know. There is no place that shows which pitches exist, where they are, what an hour costs and what is free on Thursday at 21:00.
2. **Booking is a phone call.** Availability lives in the owner's notebook or WhatsApp. You call three venues to find one free hour.
3. **One person fronts the money.** The organiser pays cash on the spot and then chases 9 friends for 2,000 ֏ each.

Venue owners have the mirror problem: empty daytime hours nobody knows about, a calendar on paper, regulars who do not show up, and no way to be found by new groups.

## 2. What the research changed

**You are not first — a competitor exists.** GAMO (gamo.am) is the Armenian branch of a Georgian service (gamo.ge reports 15,000+ players, 40 venues, 3 cities, 10 sports in Georgia). In Yerevan it lists football, basketball, tennis, volleyball, bowling and table tennis venues, with a live calendar, **card prepayment** and SMS confirmation. Published Yerevan football prices on it: 22,000–35,000 ֏ per hour. Its own site states **10 organisations in Yerevan** against 40 in Tbilisi (checked by you, 30 Nov 2026) — and that is across all six sports, so only a handful are football pitches. Whether it has native apps is not verified.

This does not kill the idea; it sharpens it. Ten venues after launching is a sign that the prepaid-card model is hard to sell to Yerevan venue owners, not that the demand is missing. A web marketplace with mandatory card prepayment covers the venues willing to accept that. The rest of the market — which is most of it — still runs on phone calls and cash. That is the opening:

| | GAMO-style marketplace | Dasht |
|---|---|---|
| Entry for venues | Online card acquiring, prepaid model | **Free, pay-at-venue**; nothing changes in how they get paid |
| Core object | A one-off slot | **The weekly game** — a recurring slot for a group |
| Who it is built for | A buyer | **The organiser** who has to fill the pitch and collect the money |
| Venue tool | Listing + calendar | **Replaces the notebook**: phone/walk-in bookings and regulars go in the same calendar |
| Surface | Web | Native iOS + Android, Armenian first |

**Global pattern.** Playtomic (padel, Europe) and Playo (India) both run the same model: marketplace commission per booking **plus** management software for the venue, with payment routed to the venue and the platform taking its cut automatically. Both started by owning the venue's calendar. The lesson: *the side that controls the calendar wins*; the consumer app is distribution.

**Payments in Armenia.** Online acceptance is real but takes paperwork: card vPOS through a bank (Ameriabank, ACBA, AEB and others; the bank needs your domain/IP and a legal entity), plus wallets Idram and Telcell with merchant APIs. Fees quoted publicly are in the 1.5–3% range. None of this is needed for the MVP, and all of it is needed for the first paid feature — start the legal entity and bank conversation in parallel with the pilot.

## 3. The sharpened idea

> **Dasht is where your weekly game lives.** Find a pitch, book it in two taps, keep your hour every week, and stop chasing your friends for money.

Three decisions follow from that sentence:

1. **Supply first.** A marketplace with 5 venues is useless; one with 40 of Yerevan's pitches is the default. The venue side must be valuable *even with zero players on the app* — a free digital calendar on the owner's phone that prevents double bookings and remembers regulars. That is why manual bookings and weekly series are in the MVP and not "later".
2. **Request → confirm, pay at the venue.** Owners will not hand their calendar to an app on day one. Default is: player requests, owner taps Confirm. Venues that trust it switch on auto-confirm. No money moves through the app in the MVP.
3. **The organiser is the customer.** The "split" pain is solved in the MVP at zero cost: every booking shows the per-person share and gives a ready message for the group chat (address, time, "2,200 ֏ each"). Real in-app collection is the first monetised feature.

### The riskiest assumptions (test these, in this order)

1. Venue owners will keep their calendar up to date in the app. *If the calendar is wrong once, players stop trusting it.* → Onboard 10 venues by hand and watch for two weeks.
2. Players will book in an app instead of calling. → Measure requests per venue per week.
3. Organisers want to collect money through the app enough to accept a fee. → Count how often the share message is used; interview 10 organisers.

## 4. MVP scope (football, Yerevan)

One app, two modes. Armenian, Russian, English.

### Player

| # | Feature | Notes |
|---|---|---|
| P1 | Browse pitches without an account | List with district, address, format, surface, indoor/outdoor, price range |
| P2 | Filter by day and time, district, format, indoor/outdoor | "Free on Thu 21:00" is the main query |
| P3 | Venue page | Pitches, amenities, address → open in maps, call |
| P4 | Live availability grid per pitch and day | Price per hour, peak pricing visible |
| P5 | Book 1–3 hours | Sign-in by phone code only at this moment |
| P6 | Repeat weekly (up to 12 weeks) | Taken weeks are skipped and reported |
| P7 | My bookings | Upcoming / past, status, cancel until 3 h before |
| P8 | Share with the team | Per-person share calculator + message for the group chat |

### Venue owner

| # | Feature | Notes |
|---|---|---|
| V1 | Create venue profile | Name, district, address, phone, amenities, description |
| V2 | Add pitches | Format, surface, indoor/outdoor |
| V3 | Opening hours per weekday | Including after midnight |
| V4 | Prices | Base price + peak rules (days × hours) |
| V5 | Day calendar across pitches | Free / pending / booked / blocked |
| V6 | Requests inbox | Confirm or decline; optional auto-confirm |
| V7 | Manual booking | Phone and walk-in customers, weekly regulars (up to 26 weeks) |
| V8 | Block time | Maintenance, tournaments, academy training |
| V9 | Mark no-show, cancel | Starts the reliability data needed later |

### Deliberately not in the MVP

- **Online payment and real money split** — first monetised release; needs a legal entity and acquiring.
- **Push notifications** — needs store builds and a notification service; the MVP uses in-app status and the owner's requests inbox. First thing to add after the pilot (an owner who misses a request is the main failure mode).
- **Map view** — a list with districts and "open in maps" is enough at <50 venues.
- **Photos upload, reviews, ratings, chat, find-a-player / open games, other sports, other cities, web admin.**

## 5. After the MVP — monetisation path

| Stage | Feature | Revenue |
|---|---|---|
| 1 | Push notifications, photos, map, reminders | — (retention) |
| 2 | **Team wallet / split pay**: each player pays their share by card or Idram; organiser is never out of pocket | Service fee per player payment |
| 3 | Online prepayment and deposits for venues (kills no-shows) | Commission per paid booking |
| 4 | Venue Pro: revenue reports, dynamic off-peak pricing, staff accounts, web calendar | Monthly subscription (B2B) |
| 5 | Open games ("we need 2 more players"), tournaments, corporate leagues | Per-seat fee, B2B packages for companies |
| 6 | Basketball, tennis, padel, volleyball; Gyumri, Vanadzor; then the region | — (same engine) |

The data model already carries what stages 2–4 need (server-computed price per booking, series, no-show status, booking source).

## 6. Success measures for the pilot

- 10+ venues live with calendars kept current (≥80% of their real bookings entered in the app)
- 30+ app bookings per week within 6 weeks
- Median owner response time to a request < 15 minutes
- ≥25% of bookings are weekly series
- Share-with-team used on ≥40% of bookings

## Sources

- [GAMO Armenia — online booking of sports fields](https://gamo.am/en)
- [GAMO Georgia](https://gamo.ge/en) · [GAMO terms](https://gamo.ge/en/terms-and-conditions)
- [Playtomic and Stripe Connect](https://stripe.com/customers/playtomic)
- [Playtomic B2B service fees](https://helpmanager.playtomic.com/hc/en-gb/articles/50654517291537-Understanding-your-B2B-Commissions-how-they-re-calculated-invoiced-and-matched-to-your-payouts)
- [Playo partner app](https://blog.playo.co/playo-partner-app)
- [AEB vPOS](https://www.aeb.am/en/vpos) · [Ameriabank POS terms](https://ameriabank.am/Portals/0/files/Business/pos/green/POS_Terms_and_Conditions_ed9__eng.pdf)
- [Armenia's payment rails — ArCa, Idram](https://www.transfi.com/blog/armenias-payment-rails-how-they-work---arca-idram-instant-transfers)
- [Payment gateways in Armenia, 2026 guide](https://armenian-lawyer.com/business-immigration/payment-gateways-fintech-armenia/)
