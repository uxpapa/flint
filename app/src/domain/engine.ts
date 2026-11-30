/**
 * Booking rules: opening hours, prices, conflicts and weekly series.
 * Pure functions — the demo store uses them directly and the Postgres
 * functions in supabase/migrations implement the same rules server-side.
 */
import { addDays, slotStartMs, weekday } from './time';
import type { AppError, Booking, Pitch, Slot } from './types';

export const MAX_HOURS = 3;
export const MAX_PLAYER_WEEKS = 12;
export const MAX_OWNER_WEEKS = 26;
/** Players may cancel until this many hours before kick-off. */
export const CANCEL_CUTOFF_HOURS = 3;
/** How far ahead the calendar is open. */
export const BOOKING_HORIZON_DAYS = 28;

type ErrorCode = AppError['code'];

export function isOpen(pitch: Pitch, date: string, hour: number): boolean {
  const h = pitch.hours[weekday(date)];
  return !!h && hour >= h.open && hour < h.close;
}

export function openHours(pitch: Pitch, date: string): number[] {
  const h = pitch.hours[weekday(date)];
  if (!h) return [];
  return Array.from({ length: Math.max(0, h.close - h.open) }, (_, i) => h.open + i);
}

/** The last matching rule wins, so owners can layer "evenings" then "weekend evenings". */
export function priceAt(pitch: Pitch, date: string, hour: number): number {
  const day = weekday(date);
  let price = pitch.basePriceAmd;
  for (const rule of pitch.priceRules) {
    if (rule.days.includes(day) && hour >= rule.fromHour && hour < rule.toHour) {
      price = rule.priceAmd;
    }
  }
  return price;
}

export function totalPrice(pitch: Pitch, date: string, startHour: number, hours: number): number {
  let sum = 0;
  for (let i = 0; i < hours; i++) sum += priceAt(pitch, date, startHour + i);
  return sum;
}

export function holdsSlot(b: Pick<Booking, 'status'>): boolean {
  return b.status === 'pending' || b.status === 'confirmed';
}

function interval(b: Pick<Booking, 'date' | 'startHour' | 'hours'>): [number, number] {
  return [slotStartMs(b.date, b.startHour), slotStartMs(b.date, b.startHour + b.hours)];
}

export function overlaps(
  a: Pick<Booking, 'date' | 'startHour' | 'hours'>,
  b: Pick<Booking, 'date' | 'startHour' | 'hours'>,
): boolean {
  const [a0, a1] = interval(a);
  const [b0, b1] = interval(b);
  return a0 < b1 && b0 < a1;
}

/** Bookings of this pitch that hold the given hour. Works across midnight. */
export function bookingAt(pitchBookings: Booking[], date: string, hour: number): Booking | undefined {
  const probe = { date, startHour: hour, hours: 1 };
  return pitchBookings.find((b) => holdsSlot(b) && overlaps(b, probe));
}

export function computeSlots(
  pitch: Pitch,
  date: string,
  pitchBookings: Booking[],
  nowMs: number,
  userId: string | null,
): Slot[] {
  return openHours(pitch, date).map((hour) => {
    const taken = bookingAt(pitchBookings, date, hour);
    let state: Slot['state'] = 'free';
    if (taken) state = userId && taken.userId === userId ? 'mine' : 'taken';
    else if (slotStartMs(date, hour) <= nowMs) state = 'past';
    return { hour, priceAmd: priceAt(pitch, date, hour), state };
  });
}

/** Returns why a booking cannot be made, or null if it can. */
export function checkBooking(
  pitch: Pitch,
  pitchBookings: Booking[],
  req: { date: string; startHour: number; hours: number },
  nowMs: number,
  opts: { ignoreOpeningHours?: boolean } = {},
): ErrorCode | null {
  if (slotStartMs(req.date, req.startHour) <= nowMs) return 'in_past';
  if (!opts.ignoreOpeningHours) {
    for (let i = 0; i < req.hours; i++) {
      if (!isOpen(pitch, req.date, req.startHour + i)) return 'closed';
    }
  }
  if (pitchBookings.some((b) => holdsSlot(b) && overlaps(b, req))) return 'slot_taken';
  return null;
}

export function seriesDates(date: string, weeks: number): string[] {
  return Array.from({ length: weeks }, (_, i) => addDays(date, i * 7));
}

export function canPlayerCancel(b: Booking, nowMs: number): boolean {
  return (
    holdsSlot(b) && slotStartMs(b.date, b.startHour) - nowMs >= CANCEL_CUTOFF_HOURS * 3_600_000
  );
}

export function isUpcoming(b: Booking, nowMs: number): boolean {
  return slotStartMs(b.date, b.startHour + b.hours) > nowMs;
}

/** Longest run of free hours starting at `hour`, capped at MAX_HOURS. */
export function maxDuration(slots: Slot[], hour: number): number {
  let n = 0;
  while (n < MAX_HOURS && slots.find((s) => s.hour === hour + n)?.state === 'free') n++;
  return n;
}

/** Per-person share, rounded up to the next 100 ֏ so the organiser is never short. */
export function sharePerPlayer(totalAmd: number, players: number): number {
  if (players <= 0) return totalAmd;
  return Math.ceil(totalAmd / players / 100) * 100;
}
