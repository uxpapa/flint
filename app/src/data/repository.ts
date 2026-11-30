import type {
  Booking,
  BookingResult,
  ManualBooking,
  NewBooking,
  Pitch,
  Profile,
  Slot,
  Venue,
  VenueFilter,
  VenueSummary,
} from '@/domain/types';

/**
 * Everything the screens need from a backend. Two implementations exist:
 * `demo` (on-device, seeded) and `supabase`. Screens never import either
 * directly — they go through `repo` from `@/data`.
 */
export interface Repository {
  readonly kind: 'demo' | 'supabase';

  // ── Auth ────────────────────────────────────────────────────────────────
  getProfile(): Promise<Profile | null>;
  /** Sends a one-time code by SMS. Phone in E.164 (+374XXXXXXXX). */
  requestCode(phone: string): Promise<void>;
  verifyCode(phone: string, code: string): Promise<Profile>;
  updateProfile(patch: Partial<Pick<Profile, 'fullName' | 'isOwner'>>): Promise<Profile>;
  signOut(): Promise<void>;

  // ── Player ──────────────────────────────────────────────────────────────
  listVenues(filter: VenueFilter): Promise<VenueSummary[]>;
  getVenue(id: string): Promise<Venue>;
  getSlots(pitchId: string, date: string): Promise<Slot[]>;
  createBooking(input: NewBooking): Promise<BookingResult>;
  listMyBookings(): Promise<Booking[]>;
  getBooking(id: string): Promise<Booking>;
  /** Player cancels own booking (allowed until the venue's cut-off). */
  cancelBooking(id: string, wholeSeries?: boolean): Promise<void>;

  // ── Venue owner ─────────────────────────────────────────────────────────
  listMyVenues(): Promise<Venue[]>;
  saveVenue(venue: Omit<Venue, 'id' | 'ownerId' | 'pitches'> & { id?: string }): Promise<Venue>;
  savePitch(pitch: Omit<Pitch, 'id'> & { id?: string }): Promise<Pitch>;
  /** All bookings and blocks of a venue between two dates (inclusive). */
  listVenueBookings(venueId: string, fromDate: string, toDate: string): Promise<Booking[]>;
  listPendingRequests(): Promise<Booking[]>;
  respondToBooking(id: string, accept: boolean): Promise<void>;
  createManualBooking(input: ManualBooking): Promise<BookingResult>;
  /** Owner removes a manual entry/block, cancels a player booking or marks a no-show. */
  ownerSetStatus(id: string, status: 'cancelled' | 'no_show', wholeSeries?: boolean): Promise<void>;
}
