/**
 * Supabase data source. Written against supabase/migrations/0001_init.sql —
 * the contract is summarised in ./supabase-rows.md. Reads go through RLS-
 * protected tables and views, every booking write through an RPC so price,
 * opening hours and conflicts are decided by the database.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  AppError,
  type Amenity,
  type Booking,
  type BookingResult,
  type District,
  type Pitch,
  type PriceRule,
  type Profile,
  type Venue,
} from '@/domain/types';

import type { Repository } from './repository';

// ── Row shapes (snake_case, as stored) ──────────────────────────────────────

interface ProfileRow {
  id: string;
  phone: string;
  full_name: string;
  is_owner: boolean;
}

interface RuleRow {
  id: string;
  days: number[];
  from_hour: number;
  to_hour: number;
  price_amd: number;
  sort_order: number;
}

interface PitchRow {
  id: string;
  venue_id: string;
  name: string;
  format: Pitch['format'];
  surface: Pitch['surface'];
  cover: Pitch['cover'];
  base_price_amd: number;
  hours: Pitch['hours'];
  active: boolean;
  price_rules?: RuleRow[];
}

interface VenueRow {
  id: string;
  owner_id: string;
  name: string;
  district: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  description: string;
  amenities: string[];
  auto_confirm: boolean;
  published: boolean;
  pitches?: PitchRow[];
}

interface BookingRow {
  id: string;
  pitch_id: string;
  venue_id: string;
  user_id: string | null;
  date: string;
  start_hour: number;
  hours: number;
  status: Booking['status'];
  source: Booking['source'];
  price_amd: number;
  customer_name: string;
  customer_phone: string;
  note: string;
  series_id: string | null;
  created_at: string;
  venue_name: string;
  pitch_name: string;
  venue_address: string;
  venue_phone: string;
}

// ── Mapping ────────────────────────────────────────────────────────────────

const toProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  phone: r.phone,
  fullName: r.full_name,
  isOwner: r.is_owner,
});

const toRule = (r: RuleRow): PriceRule => ({
  id: r.id,
  days: r.days,
  fromHour: r.from_hour,
  toHour: r.to_hour,
  priceAmd: r.price_amd,
});

export const toPitch = (r: PitchRow): Pitch => ({
  id: r.id,
  venueId: r.venue_id,
  name: r.name,
  format: r.format,
  surface: r.surface,
  cover: r.cover,
  basePriceAmd: r.base_price_amd,
  hours: r.hours,
  // Order matters: when rules overlap, the last one wins.
  priceRules: [...(r.price_rules ?? [])].sort((a, b) => a.sort_order - b.sort_order).map(toRule),
  active: r.active,
});

export const toVenue = (r: VenueRow): Venue => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  district: r.district as District,
  address: r.address,
  lat: r.lat,
  lng: r.lng,
  phone: r.phone,
  description: r.description,
  amenities: r.amenities as Amenity[],
  autoConfirm: r.auto_confirm,
  published: r.published,
  pitches: (r.pitches ?? []).map(toPitch).sort((a, b) => a.name.localeCompare(b.name)),
});

export const toBooking = (r: BookingRow): Booking => ({
  id: r.id,
  pitchId: r.pitch_id,
  venueId: r.venue_id,
  userId: r.user_id,
  date: r.date,
  startHour: r.start_hour,
  hours: r.hours,
  status: r.status,
  source: r.source,
  priceAmd: r.price_amd,
  customerName: r.customer_name,
  customerPhone: r.customer_phone,
  note: r.note,
  seriesId: r.series_id,
  createdAt: r.created_at,
  venueName: r.venue_name,
  pitchName: r.pitch_name,
  venueAddress: r.venue_address,
  venuePhone: r.venue_phone,
});

const KNOWN = new Set<AppError['code']>([
  'slot_taken',
  'closed',
  'in_past',
  'not_signed_in',
  'not_allowed',
  'not_found',
  'too_late',
]);

/** The RPCs raise with the error code as the whole message. */
export function toAppError(e: { message?: string; code?: string } | null): AppError {
  const msg = (e?.message ?? '').trim() as AppError['code'];
  if (KNOWN.has(msg)) return new AppError(msg);
  // Postgres "insufficient privilege" — an RLS policy or grant said no.
  if (e?.code === '42501') return new AppError('not_allowed');
  // PostgREST "no rows" for .single()
  if (e?.code === 'PGRST116') return new AppError('not_found');
  return new AppError('unknown', e?.message);
}

function unwrap<T>(res: { data: T | null; error: { message?: string; code?: string } | null }): T {
  if (res.error) throw toAppError(res.error);
  return res.data as T;
}

const VENUE_SELECT = '*, pitches(*, price_rules(*))';

// ── Repository ─────────────────────────────────────────────────────────────

/** For contract tests against a bare PostgREST, which has no auth service: act as this user with this token. */
export interface FixedSession {
  userId: string;
  accessToken: string;
}

export function createSupabaseRepository(
  url: string,
  anonKey: string,
  fixedSession?: () => FixedSession | null,
): Repository {
  const db: SupabaseClient = fixedSession
    ? createClient(url, anonKey, { accessToken: async () => fixedSession()?.accessToken ?? anonKey })
    : createClient(url, anonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      });

  async function uid(): Promise<string | null> {
    if (fixedSession) return fixedSession()?.userId ?? null;
    const { data } = await db.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async function requireUid(): Promise<string> {
    const id = await uid();
    if (!id) throw new AppError('not_signed_in');
    return id;
  }

  async function profileOf(id: string): Promise<Profile | null> {
    const row = unwrap(await db.from('profiles').select('*').eq('id', id).maybeSingle<ProfileRow>());
    return row ? toProfile(row) : null;
  }

  function toResult(json: { created: BookingRow[]; skipped_dates: string[] }): BookingResult {
    return { created: json.created.map(toBooking), skippedDates: json.skipped_dates };
  }

  return {
    kind: 'supabase',

    async getProfile() {
      const id = await uid();
      return id ? profileOf(id) : null;
    },

    async requestCode(phone) {
      if (!/^\+374\d{8}$/.test(phone)) throw new AppError('bad_phone');
      const { error } = await db.auth.signInWithOtp({ phone });
      if (error) throw new AppError('unknown', error.message);
    },

    async verifyCode(phone, code) {
      const { data, error } = await db.auth.verifyOtp({ phone, token: code, type: 'sms' });
      if (error || !data.user) throw new AppError('bad_code', error?.message);
      const profile = await profileOf(data.user.id);
      if (!profile) throw new AppError('unknown', 'profile row missing');
      return profile;
    },

    async updateProfile(patch) {
      const id = await requireUid();
      const row: Partial<ProfileRow> = {};
      if (patch.fullName !== undefined) row.full_name = patch.fullName;
      if (patch.isOwner !== undefined) row.is_owner = patch.isOwner;
      return toProfile(unwrap(await db.from('profiles').update(row).eq('id', id).select().single<ProfileRow>()));
    },

    async signOut() {
      await db.auth.signOut();
    },

    async listVenues(filter) {
      type Item = { venue: VenueRow; min_price_amd: number; max_price_amd: number; free_hours: number[] | null };
      const rows = unwrap(
        await db.rpc('list_venues', {
          p_district: filter.district ?? null,
          p_format: filter.format ?? null,
          p_cover: filter.cover ?? null,
          p_date: filter.date ?? null,
          p_hour: filter.date ? (filter.hour ?? null) : null,
          p_query: filter.query?.trim() || null,
        }),
      ) as Item[];
      return rows.map((r) => ({
        venue: toVenue(r.venue),
        minPriceAmd: r.min_price_amd,
        maxPriceAmd: r.max_price_amd,
        freeHours: r.free_hours,
      }));
    },

    async getVenue(id) {
      return toVenue(unwrap(await db.from('venues').select(VENUE_SELECT).eq('id', id).single<VenueRow>()));
    },

    async getSlots(pitchId, date) {
      type Row = { hour: number; price_amd: number; state: 'free' | 'taken' | 'past' | 'mine' };
      const rows = unwrap(await db.rpc('get_slots', { p_pitch_id: pitchId, p_date: date })) as Row[];
      return rows.map((r) => ({ hour: r.hour, priceAmd: r.price_amd, state: r.state }));
    },

    async createBooking(input) {
      await requireUid();
      return toResult(
        unwrap(
          await db.rpc('create_booking', {
            p_pitch_id: input.pitchId,
            p_date: input.date,
            p_start_hour: input.startHour,
            p_hours: input.hours,
            p_weeks: input.weeks,
            p_note: input.note ?? '',
          }),
        ),
      );
    },

    async listMyBookings() {
      const id = await requireUid();
      const rows = unwrap(await db.from('booking_details').select('*').eq('user_id', id)) as BookingRow[];
      return rows.map(toBooking);
    },

    async getBooking(id) {
      await requireUid();
      return toBooking(unwrap(await db.from('booking_details').select('*').eq('id', id).single<BookingRow>()));
    },

    async cancelBooking(id, wholeSeries) {
      unwrap(await db.rpc('cancel_booking', { p_id: id, p_whole_series: !!wholeSeries }));
    },

    async listMyVenues() {
      const id = await requireUid();
      const rows = unwrap(
        await db.from('venues').select(VENUE_SELECT).eq('owner_id', id).order('created_at'),
      ) as VenueRow[];
      return rows.map(toVenue);
    },

    async saveVenue(input) {
      const owner = await requireUid();
      const row = {
        owner_id: owner,
        name: input.name,
        district: input.district,
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        phone: input.phone,
        description: input.description,
        amenities: input.amenities,
        auto_confirm: input.autoConfirm,
        published: input.published,
      };
      const query = input.id
        ? db.from('venues').update(row).eq('id', input.id)
        : db.from('venues').insert(row);
      return toVenue(unwrap(await query.select(VENUE_SELECT).single<VenueRow>()));
    },

    async savePitch(input) {
      await requireUid();
      const row = {
        venue_id: input.venueId,
        name: input.name,
        format: input.format,
        surface: input.surface,
        cover: input.cover,
        base_price_amd: input.basePriceAmd,
        hours: input.hours,
        active: input.active,
      };
      const query = input.id
        ? db.from('pitches').update(row).eq('id', input.id)
        : db.from('pitches').insert(row);
      const saved = unwrap(await query.select('id').single<{ id: string }>());

      // Rules are replaced as a set. Not atomic: if the insert fails the pitch
      // is left with its base price only, which is safe (never a wrong price).
      unwrap(await db.from('price_rules').delete().eq('pitch_id', saved.id));
      if (input.priceRules.length) {
        unwrap(
          await db.from('price_rules').insert(
            input.priceRules.map((r, i) => ({
              pitch_id: saved.id,
              days: r.days,
              from_hour: r.fromHour,
              to_hour: r.toHour,
              price_amd: r.priceAmd,
              sort_order: i,
            })),
          ),
        );
      }
      return toPitch(
        unwrap(await db.from('pitches').select('*, price_rules(*)').eq('id', saved.id).single<PitchRow>()),
      );
    },

    async listVenueBookings(venueId, fromDate, toDate) {
      await requireUid();
      const rows = unwrap(
        await db.from('booking_details').select('*').eq('venue_id', venueId).gte('date', fromDate).lte('date', toDate),
      ) as BookingRow[];
      return rows.map(toBooking);
    },

    async listPendingRequests() {
      const id = await requireUid();
      const venues = unwrap(await db.from('venues').select('id').eq('owner_id', id)) as { id: string }[];
      if (!venues.length) return [];
      const rows = unwrap(
        await db
          .from('booking_details')
          .select('*')
          .eq('status', 'pending')
          .in('venue_id', venues.map((v) => v.id)),
      ) as BookingRow[];
      return rows.map(toBooking);
    },

    async respondToBooking(id, accept) {
      unwrap(await db.rpc('respond_to_booking', { p_id: id, p_accept: accept }));
    },

    async createManualBooking(input) {
      await requireUid();
      return toResult(
        unwrap(
          await db.rpc('create_manual_booking', {
            p_pitch_id: input.pitchId,
            p_date: input.date,
            p_start_hour: input.startHour,
            p_hours: input.hours,
            p_weeks: input.weeks,
            p_source: input.source,
            p_customer_name: input.customerName ?? '',
            p_customer_phone: input.customerPhone ?? '',
            p_note: input.note ?? '',
          }),
        ),
      );
    },

    async ownerSetStatus(id, status, wholeSeries) {
      unwrap(await db.rpc('owner_set_status', { p_id: id, p_status: status, p_whole_series: !!wholeSeries }));
    },
  };
}
