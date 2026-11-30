import { describe, expect, it } from 'vitest';

import {
  bookingAt,
  canPlayerCancel,
  checkBooking,
  computeSlots,
  maxDuration,
  openHours,
  priceAt,
  seriesDates,
  sharePerPlayer,
  totalPrice,
} from './engine';
import { addDays, dateOf, formatRange, slotStartMs, today, weekday } from './time';
import type { Booking, Pitch } from './types';

// 2026-12-03 is a Thursday, 2026-12-05 a Saturday.
const THU = '2026-12-03';
const FRI = '2026-12-04';
const SAT = '2026-12-05';

const pitch: Pitch = {
  id: 'p1',
  venueId: 'v1',
  name: 'A',
  format: '5x5',
  surface: 'artificial',
  cover: 'indoor',
  basePriceAmd: 12000,
  hours: [
    { open: 9, close: 24 },
    { open: 9, close: 24 },
    { open: 9, close: 24 },
    { open: 9, close: 26 },
    { open: 9, close: 26 },
    { open: 10, close: 26 },
    null,
  ],
  priceRules: [
    { id: 'r1', days: [0, 1, 2, 3, 4], fromHour: 18, toHour: 26, priceAmd: 18000 },
    { id: 'r2', days: [5, 6], fromHour: 10, toHour: 26, priceAmd: 20000 },
    { id: 'r3', days: [4, 5], fromHour: 20, toHour: 23, priceAmd: 24000 },
  ],
  active: true,
};

function booking(over: Partial<Booking>): Booking {
  return {
    id: 'b',
    pitchId: 'p1',
    venueId: 'v1',
    userId: 'u1',
    date: THU,
    startHour: 20,
    hours: 1,
    status: 'confirmed',
    source: 'app',
    priceAmd: 0,
    customerName: '',
    customerPhone: '',
    note: '',
    seriesId: null,
    createdAt: '',
    venueName: '',
    pitchName: '',
    venueAddress: '',
    venuePhone: '',
    ...over,
  };
}

const noon = (date: string) => slotStartMs(date, 12);

describe('time', () => {
  it('uses Monday-based weekdays', () => {
    expect(weekday(THU)).toBe(3);
    expect(weekday(SAT)).toBe(5);
    expect(weekday('2026-12-06')).toBe(6);
  });

  it('puts Yerevan four hours ahead of UTC', () => {
    expect(new Date(slotStartMs(THU, 21)).toISOString()).toBe('2026-12-03T17:00:00.000Z');
    expect(dateOf(Date.UTC(2026, 11, 3, 21, 30))).toBe(FRI);
    expect(today(Date.UTC(2026, 11, 3, 19, 59))).toBe(THU);
  });

  it('treats hour 24+ as the next calendar day of the same business day', () => {
    expect(slotStartMs(THU, 25)).toBe(slotStartMs(FRI, 1));
    expect(formatRange(23, 2)).toBe('23:00–01:00');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('prices', () => {
  it('falls back to the base price', () => {
    expect(priceAt(pitch, THU, 11)).toBe(12000);
  });

  it('applies the last matching rule', () => {
    expect(priceAt(pitch, THU, 19)).toBe(18000);
    expect(priceAt(pitch, FRI, 21)).toBe(24000);
    expect(priceAt(pitch, SAT, 21)).toBe(24000);
    expect(priceAt(pitch, SAT, 23)).toBe(20000);
  });

  it('sums each hour at its own price', () => {
    expect(totalPrice(pitch, THU, 17, 2)).toBe(12000 + 18000);
    expect(totalPrice(pitch, FRI, 22, 2)).toBe(24000 + 18000);
  });

  it('rounds the share up to 100 ֏', () => {
    expect(sharePerPlayer(22000, 10)).toBe(2200);
    expect(sharePerPlayer(22000, 12)).toBe(1900);
    expect(sharePerPlayer(18000, 7) * 7).toBeGreaterThanOrEqual(18000);
  });
});

describe('opening hours', () => {
  it('lists hours including after midnight', () => {
    expect(openHours(pitch, THU).at(-1)).toBe(25);
    expect(openHours(pitch, '2026-12-06')).toEqual([]);
  });

  it('rejects bookings outside opening hours unless the owner blocks time', () => {
    const req = { date: THU, startHour: 7, hours: 1 };
    expect(checkBooking(pitch, [], req, noon('2026-12-01'))).toBe('closed');
    expect(checkBooking(pitch, [], req, noon('2026-12-01'), { ignoreOpeningHours: true })).toBeNull();
    expect(checkBooking(pitch, [], { date: THU, startHour: 25, hours: 2 }, noon('2026-12-01'))).toBe(
      'closed',
    );
  });
});

describe('conflicts', () => {
  const now = noon('2026-12-01');

  it('rejects an overlapping booking of a different length', () => {
    const existing = [booking({ startHour: 20, hours: 2 })];
    expect(checkBooking(pitch, existing, { date: THU, startHour: 19, hours: 2 }, now)).toBe(
      'slot_taken',
    );
    expect(checkBooking(pitch, existing, { date: THU, startHour: 21, hours: 1 }, now)).toBe(
      'slot_taken',
    );
    expect(checkBooking(pitch, existing, { date: THU, startHour: 22, hours: 1 }, now)).toBeNull();
    expect(checkBooking(pitch, existing, { date: THU, startHour: 19, hours: 1 }, now)).toBeNull();
  });

  it('frees the slot when a booking is declined or cancelled', () => {
    for (const status of ['declined', 'cancelled', 'no_show'] as const) {
      const existing = [booking({ status })];
      expect(checkBooking(pitch, existing, { date: THU, startHour: 20, hours: 1 }, now)).toBeNull();
    }
    expect(
      checkBooking(pitch, [booking({ status: 'pending' })], { date: THU, startHour: 20, hours: 1 }, now),
    ).toBe('slot_taken');
  });

  it('sees a late booking from the previous business day', () => {
    // Thursday 24:00–26:00 is Friday 00:00–02:00.
    const late = [booking({ date: THU, startHour: 24, hours: 2 })];
    expect(bookingAt(late, FRI, 1)).toBeDefined();
    expect(bookingAt(late, FRI, 2)).toBeUndefined();
  });

  it('rejects the past', () => {
    expect(checkBooking(pitch, [], { date: THU, startHour: 12, hours: 1 }, noon(THU))).toBe('in_past');
    expect(checkBooking(pitch, [], { date: THU, startHour: 13, hours: 1 }, noon(THU))).toBeNull();
  });
});

describe('slots', () => {
  it('marks free, taken, mine and past', () => {
    const bookings = [
      booking({ id: 'a', startHour: 20, userId: 'me' }),
      booking({ id: 'b', startHour: 21, userId: 'other' }),
    ];
    const slots = computeSlots(pitch, THU, bookings, noon(THU), 'me');
    const state = (h: number) => slots.find((s) => s.hour === h)?.state;
    expect(state(11)).toBe('past');
    expect(state(12)).toBe('past');
    expect(state(13)).toBe('free');
    expect(state(20)).toBe('mine');
    expect(state(21)).toBe('taken');
    expect(slots.find((s) => s.hour === 19)?.priceAmd).toBe(18000);
  });

  it('caps the duration at the next taken hour', () => {
    const slots = computeSlots(pitch, THU, [booking({ startHour: 20 })], noon('2026-12-01'), null);
    expect(maxDuration(slots, 18)).toBe(2);
    expect(maxDuration(slots, 14)).toBe(3);
    expect(maxDuration(slots, 25)).toBe(1);
    expect(maxDuration(slots, 20)).toBe(0);
  });
});

describe('series and cancellation', () => {
  it('repeats on the same weekday', () => {
    expect(seriesDates(THU, 3)).toEqual([THU, '2026-12-10', '2026-12-17']);
  });

  it('lets players cancel only before the cut-off', () => {
    const b = booking({ startHour: 20 });
    expect(canPlayerCancel(b, slotStartMs(THU, 17))).toBe(true);
    expect(canPlayerCancel(b, slotStartMs(THU, 17) + 1)).toBe(false);
    expect(canPlayerCancel(booking({ status: 'cancelled' }), slotStartMs(THU, 10))).toBe(false);
  });
});
