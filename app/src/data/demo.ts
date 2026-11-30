/**
 * On-device data source. Lets the whole product be shown and tested without a
 * backend: same rules as the server (via domain/engine), data kept in
 * AsyncStorage. Any phone number signs in with the code DEMO_CODE.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  canPlayerCancel,
  checkBooking,
  computeSlots,
  holdsSlot,
  MAX_HOURS,
  MAX_OWNER_WEEKS,
  MAX_PLAYER_WEEKS,
  seriesDates,
  totalPrice,
} from '@/domain/engine';
import { pitchMatches, priceRange, venueMatches } from '@/domain/search';
import { today } from '@/domain/time';
import {
  AppError,
  type Booking,
  type BookingResult,
  type ManualBooking,
  type Pitch,
  type Profile,
  type Venue,
} from '@/domain/types';

import { seedBookings, seedVenues } from './demo-seed';
import type { Repository } from './repository';

export const DEMO_CODE = '1234';
const KEY = 'dasht.demo.v1';

interface State {
  profile: Profile | null;
  venues: Venue[];
  bookings: Booking[];
  seq: number;
}

let state: State | null = null;

function fresh(): State {
  const venues = seedVenues();
  return { profile: null, venues, bookings: seedBookings(venues, today()), seq: 1 };
}

async function load(): Promise<State> {
  if (state) return state;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    state = raw ? (JSON.parse(raw) as State) : fresh();
  } catch {
    state = fresh();
  }
  return state;
}

async function save() {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private browsing); the session still works in memory.
  }
}

const id = (s: State, prefix: string) => `${prefix}${Date.now().toString(36)}${s.seq++}`;

function findPitch(s: State, pitchId: string): { venue: Venue; pitch: Pitch } {
  for (const venue of s.venues) {
    const pitch = venue.pitches.find((p) => p.id === pitchId);
    if (pitch) return { venue, pitch };
  }
  throw new AppError('not_found');
}

function requireProfile(s: State): Profile {
  if (!s.profile) throw new AppError('not_signed_in');
  return s.profile;
}

function requireOwnBooking(s: State, bookingId: string, asOwner: boolean): Booking {
  const me = requireProfile(s);
  const b = s.bookings.find((x) => x.id === bookingId);
  if (!b) throw new AppError('not_found');
  const venue = s.venues.find((v) => v.id === b.venueId);
  const allowed = asOwner ? venue?.ownerId === me.id : b.userId === me.id;
  if (!allowed) throw new AppError('not_allowed');
  return b;
}

function series(s: State, b: Booking, whole: boolean | undefined): Booking[] {
  if (!whole || !b.seriesId) return [b];
  return s.bookings.filter((x) => x.seriesId === b.seriesId && x.date >= b.date && holdsSlot(x));
}

function book(
  s: State,
  input: ManualBooking | (Omit<ManualBooking, 'source'> & { source: 'app' }),
  me: Profile,
): BookingResult {
  const { venue, pitch } = findPitch(s, input.pitchId);
  const isBlock = input.source === 'block';
  const now = Date.now();
  const dates = seriesDates(input.date, input.weeks);
  const seriesId = dates.length > 1 ? id(s, 's') : null;
  const created: Booking[] = [];
  const skippedDates: string[] = [];

  dates.forEach((date, i) => {
    const req = { date, startHour: input.startHour, hours: input.hours };
    const existing = s.bookings.filter((b) => b.pitchId === pitch.id);
    const problem = checkBooking(pitch, existing, req, now, { ignoreOpeningHours: isBlock });
    if (problem) {
      if (i === 0) throw new AppError(problem);
      skippedDates.push(date);
      return;
    }
    const b: Booking = {
      id: id(s, 'b'),
      pitchId: pitch.id,
      venueId: venue.id,
      userId: input.source === 'app' ? me.id : null,
      ...req,
      status: input.source === 'app' && !venue.autoConfirm ? 'pending' : 'confirmed',
      source: input.source,
      priceAmd: isBlock ? 0 : totalPrice(pitch, date, input.startHour, input.hours),
      customerName: input.source === 'app' ? me.fullName : (input.customerName ?? ''),
      customerPhone: input.source === 'app' ? me.phone : (input.customerPhone ?? ''),
      note: input.note ?? '',
      seriesId,
      createdAt: new Date(now).toISOString(),
      venueName: venue.name,
      pitchName: pitch.name,
      venueAddress: venue.address,
      venuePhone: venue.phone,
    };
    s.bookings.push(b);
    created.push(b);
  });
  return { created, skippedDates };
}

function checkShape(hours: number, weeks: number, maxWeeks: number, maxHours = MAX_HOURS) {
  if (!Number.isInteger(hours) || hours < 1 || hours > maxHours) throw new AppError('unknown');
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > maxWeeks) throw new AppError('unknown');
}

const store: Repository = {
  kind: 'demo',

  async getProfile() {
    return (await load()).profile;
  },

  async requestCode(phone) {
    if (!/^\+374\d{8}$/.test(phone)) throw new AppError('bad_phone');
  },

  async verifyCode(phone, code) {
    const s = await load();
    if (code !== DEMO_CODE) throw new AppError('bad_code');
    s.profile = { id: `u${phone.replace(/\D/g, '')}`, phone, fullName: '', isOwner: false };
    await save();
    return s.profile;
  },

  async updateProfile(patch) {
    const s = await load();
    s.profile = { ...requireProfile(s), ...patch };
    await save();
    return s.profile;
  },

  async signOut() {
    const s = await load();
    s.profile = null;
    await save();
  },

  async listVenues(filter) {
    const s = await load();
    const date = filter.date ?? today();
    const now = Date.now();
    return s.venues
      .filter((v) => venueMatches(v, filter))
      .map((venue) => {
        const [minPriceAmd, maxPriceAmd] = priceRange(venue, filter, date);
        let freeHours: number[] | null = null;
        if (filter.date) {
          const free = new Set<number>();
          for (const p of venue.pitches.filter((x) => pitchMatches(x, filter))) {
            const slots = computeSlots(p, date, s.bookings.filter((b) => b.pitchId === p.id), now, null);
            slots.filter((x) => x.state === 'free').forEach((x) => free.add(x.hour));
          }
          freeHours = [...free].sort((a, b) => a - b);
        }
        return { venue, minPriceAmd, maxPriceAmd, freeHours };
      })
      .filter((r) => {
        if (!r.freeHours) return true;
        return filter.hour != null ? r.freeHours.includes(filter.hour) : r.freeHours.length > 0;
      });
  },

  async getVenue(venueId) {
    const s = await load();
    const v = s.venues.find((x) => x.id === venueId);
    if (!v) throw new AppError('not_found');
    return v;
  },

  async getSlots(pitchId, date) {
    const s = await load();
    const { pitch } = findPitch(s, pitchId);
    return computeSlots(
      pitch,
      date,
      s.bookings.filter((b) => b.pitchId === pitchId),
      Date.now(),
      s.profile?.id ?? null,
    );
  },

  async createBooking(input) {
    const s = await load();
    const me = requireProfile(s);
    checkShape(input.hours, input.weeks, MAX_PLAYER_WEEKS);
    const result = book(s, { ...input, source: 'app' }, me);
    await save();
    return result;
  },

  async listMyBookings() {
    const s = await load();
    const me = requireProfile(s);
    return s.bookings.filter((b) => b.userId === me.id);
  },

  async getBooking(bookingId) {
    const s = await load();
    const me = requireProfile(s);
    const b = s.bookings.find((x) => x.id === bookingId);
    if (!b) throw new AppError('not_found');
    const owner = s.venues.find((v) => v.id === b.venueId)?.ownerId;
    if (b.userId !== me.id && owner !== me.id) throw new AppError('not_allowed');
    return b;
  },

  async cancelBooking(bookingId, wholeSeries) {
    const s = await load();
    const b = requireOwnBooking(s, bookingId, false);
    if (!canPlayerCancel(b, Date.now())) throw new AppError('too_late');
    series(s, b, wholeSeries).forEach((x) => (x.status = 'cancelled'));
    await save();
  },

  async listMyVenues() {
    const s = await load();
    const me = requireProfile(s);
    return s.venues.filter((v) => v.ownerId === me.id);
  },

  async saveVenue(input) {
    const s = await load();
    const me = requireProfile(s);
    if (input.id) {
      const v = s.venues.find((x) => x.id === input.id);
      if (!v) throw new AppError('not_found');
      if (v.ownerId !== me.id) throw new AppError('not_allowed');
      Object.assign(v, input);
      s.bookings
        .filter((b) => b.venueId === v.id)
        .forEach((b) => Object.assign(b, { venueName: v.name, venueAddress: v.address, venuePhone: v.phone }));
      await save();
      return v;
    }
    const v: Venue = { ...input, id: id(s, 'v'), ownerId: me.id, pitches: [] };
    s.venues.push(v);
    await save();
    return v;
  },

  async savePitch(input) {
    const s = await load();
    const me = requireProfile(s);
    const venue = s.venues.find((v) => v.id === input.venueId);
    if (!venue) throw new AppError('not_found');
    if (venue.ownerId !== me.id) throw new AppError('not_allowed');
    const rules = input.priceRules.map((r) => ({ ...r, id: r.id || id(s, 'r') }));
    if (input.id) {
      const i = venue.pitches.findIndex((p) => p.id === input.id);
      if (i < 0) throw new AppError('not_found');
      venue.pitches[i] = { ...input, id: input.id, priceRules: rules };
      s.bookings.filter((b) => b.pitchId === input.id).forEach((b) => (b.pitchName = input.name));
      await save();
      return venue.pitches[i];
    }
    const pitch: Pitch = { ...input, id: id(s, 'p'), priceRules: rules };
    venue.pitches.push(pitch);
    await save();
    return pitch;
  },

  async listVenueBookings(venueId, fromDate, toDate) {
    const s = await load();
    const me = requireProfile(s);
    if (s.venues.find((v) => v.id === venueId)?.ownerId !== me.id) throw new AppError('not_allowed');
    return s.bookings.filter((b) => b.venueId === venueId && b.date >= fromDate && b.date <= toDate);
  },

  async listPendingRequests() {
    const s = await load();
    const me = requireProfile(s);
    const mine = new Set(s.venues.filter((v) => v.ownerId === me.id).map((v) => v.id));
    return s.bookings.filter((b) => mine.has(b.venueId) && b.status === 'pending');
  },

  async respondToBooking(bookingId, accept) {
    const s = await load();
    const b = requireOwnBooking(s, bookingId, true);
    if (b.status !== 'pending') throw new AppError('not_allowed');
    b.status = accept ? 'confirmed' : 'declined';
    await save();
  },

  async createManualBooking(input) {
    const s = await load();
    const me = requireProfile(s);
    const { venue } = findPitch(s, input.pitchId);
    if (venue.ownerId !== me.id) throw new AppError('not_allowed');
    checkShape(input.hours, input.weeks, MAX_OWNER_WEEKS, 24);
    const result = book(s, input, me);
    await save();
    return result;
  },

  async ownerSetStatus(bookingId, status, wholeSeries) {
    const s = await load();
    const b = requireOwnBooking(s, bookingId, true);
    series(s, b, status === 'cancelled' && wholeSeries).forEach((x) => (x.status = status));
    await save();
  },
};

/**
 * Results are copied on the way out, as they would be coming over a network:
 * callers never hold references into the store, so a later change is seen as
 * new data by the query cache instead of a silently mutated old object.
 */
export const demoRepository = Object.fromEntries(
  Object.entries(store).map(([name, member]) => [
    name,
    typeof member === 'function'
      ? async (...args: unknown[]) => {
          const result = await (member as (...a: unknown[]) => Promise<unknown>).apply(store, args);
          return result === undefined ? result : JSON.parse(JSON.stringify(result));
        }
      : member,
  ]),
) as unknown as Repository;

/** Demo only: hands one of the sample venues to the signed-in user so the owner side can be tried at once. */
export async function adoptSampleVenue(): Promise<void> {
  const s = await load();
  const me = requireProfile(s);
  // Prefer a venue where this user has an open request, so the round trip
  // "book as a player → confirm as the owner" can be shown with one phone.
  const requested = s.bookings.find((x) => x.userId === me.id && x.status === 'pending')?.venueId;
  const v =
    s.venues.find((x) => x.id === requested) ??
    s.venues.find((x) => x.ownerId !== me.id && !x.autoConfirm) ??
    s.venues.find((x) => x.ownerId !== me.id);
  if (v) v.ownerId = me.id;
  await save();
}

/** Demo only: wipe local data and start from the seed again. */
export async function resetDemo(): Promise<void> {
  state = fresh();
  await save();
}

/** Test hook. */
export function __setState(next: State | null) {
  state = next;
}
