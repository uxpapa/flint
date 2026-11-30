/**
 * Domain model shared by every data source (demo store and Supabase).
 *
 * Time model: Armenia is UTC+4 all year (no DST). A booking is described by a
 * business `date` (YYYY-MM-DD, Yerevan local) plus a `startHour` and a number
 * of whole `hours`. Hours may run past midnight: startHour 24 means 00:00 of
 * the next calendar day but still belongs to the same business day, because
 * late-evening games (23:00–01:00) are normal.
 */

export type Lang = 'hy' | 'ru' | 'en';

export type PitchFormat = '5x5' | '6x6' | '7x7' | '8x8' | '11x11';
export type Surface = 'artificial' | 'parquet' | 'rubber' | 'natural';
export type Cover = 'indoor' | 'covered' | 'outdoor';

export type Amenity =
  | 'parking'
  | 'showers'
  | 'changing_rooms'
  | 'lighting'
  | 'balls'
  | 'bibs'
  | 'cafe'
  | 'heating';

export const ALL_AMENITIES: Amenity[] = [
  'parking',
  'changing_rooms',
  'showers',
  'lighting',
  'heating',
  'balls',
  'bibs',
  'cafe',
];

export const DISTRICTS = [
  'Ajapnyak',
  'Arabkir',
  'Avan',
  'Davtashen',
  'Erebuni',
  'Kanaker-Zeytun',
  'Kentron',
  'Malatia-Sebastia',
  'Nork-Marash',
  'Nor Nork',
  'Nubarashen',
  'Shengavit',
] as const;
export type District = (typeof DISTRICTS)[number];

export interface Profile {
  id: string;
  phone: string;
  fullName: string;
  isOwner: boolean;
}

export interface Venue {
  id: string;
  ownerId: string;
  name: string;
  district: District;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  description: string;
  amenities: Amenity[];
  /** Venue confirms each request by hand unless this is on. */
  autoConfirm: boolean;
  published: boolean;
  pitches: Pitch[];
}

/** Opening window for one weekday. `close` may exceed 24 (e.g. 26 = 02:00). */
export interface DayHours {
  open: number;
  close: number;
}

/** Overrides the base hourly price for the matching weekdays and hours. */
export interface PriceRule {
  id: string;
  /** 0 = Monday … 6 = Sunday */
  days: number[];
  fromHour: number;
  toHour: number;
  priceAmd: number;
}

export interface Pitch {
  id: string;
  venueId: string;
  name: string;
  format: PitchFormat;
  surface: Surface;
  cover: Cover;
  basePriceAmd: number;
  /** Index 0 = Monday … 6 = Sunday; null = closed that day. */
  hours: (DayHours | null)[];
  priceRules: PriceRule[];
  active: boolean;
}

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'cancelled'
  | 'no_show';

/** `app` = made by a player, `manual` = entered by the venue, `block` = closed time. */
export type BookingSource = 'app' | 'manual' | 'block';

export interface Booking {
  id: string;
  pitchId: string;
  venueId: string;
  /** null for manual entries and blocks */
  userId: string | null;
  date: string;
  startHour: number;
  hours: number;
  status: BookingStatus;
  source: BookingSource;
  priceAmd: number;
  customerName: string;
  customerPhone: string;
  note: string;
  /** Shared by every booking of one weekly series. */
  seriesId: string | null;
  createdAt: string;
  /** Denormalised for list screens. */
  venueName: string;
  pitchName: string;
  venueAddress: string;
  venuePhone: string;
}

export type SlotState = 'free' | 'taken' | 'past' | 'mine';

export interface Slot {
  hour: number;
  priceAmd: number;
  state: SlotState;
}

export interface VenueFilter {
  district?: District | null;
  format?: PitchFormat | null;
  cover?: Cover | null;
  /** Only venues with at least one free hour on this date (optionally at this hour). */
  date?: string | null;
  hour?: number | null;
  query?: string;
}

/** Venue as shown in search results. */
export interface VenueSummary {
  venue: Venue;
  minPriceAmd: number;
  maxPriceAmd: number;
  /** Free hours on the filter date across all pitches, when a date was given. */
  freeHours: number[] | null;
}

export interface NewBooking {
  pitchId: string;
  date: string;
  startHour: number;
  hours: number;
  /** Total number of weekly occurrences including the first one (1 = single). */
  weeks: number;
  note?: string;
}

export interface ManualBooking extends NewBooking {
  source: 'manual' | 'block';
  customerName?: string;
  customerPhone?: string;
}

export interface BookingResult {
  created: Booking[];
  /** Dates of the series that were already taken or closed. */
  skippedDates: string[];
}

export class AppError extends Error {
  constructor(
    public code:
      | 'slot_taken'
      | 'closed'
      | 'in_past'
      | 'not_signed_in'
      | 'not_allowed'
      | 'bad_code'
      | 'bad_phone'
      | 'not_found'
      | 'too_late'
      | 'unknown',
    message?: string,
  ) {
    super(message ?? code);
  }
}
