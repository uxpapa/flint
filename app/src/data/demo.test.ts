import { beforeEach, describe, expect, it, vi } from 'vitest';

import { addDays, today } from '@/domain/time';
import { AppError } from '@/domain/types';

import { __setState, adoptSampleVenue, DEMO_CODE, demoRepository as repo } from './demo';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {} },
}));

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof AppError ? e.code : String(e);
  }
};
const signIn = async (phone: string, name: string) => {
  await repo.verifyCode(phone, DEMO_CODE);
  return repo.updateProfile({ fullName: name });
};
const date = addDays(today(), 3);

/** First hour of the day that is free for `hours` in a row on this pitch. */
async function freeHour(pitchId: string, on: string, hours = 1) {
  const slots = await repo.getSlots(pitchId, on);
  const ok = (h: number) => slots.find((s) => s.hour === h)?.state === 'free';
  const hit = slots.find((s) => Array.from({ length: hours }, (_, i) => ok(s.hour + i)).every(Boolean));
  if (!hit) throw new Error('no free hour in seed');
  return hit.hour;
}

beforeEach(() => __setState(null));

describe('demo store', () => {
  it('rejects a wrong code and a malformed phone', async () => {
    expect(await code(repo.requestCode('+3749123'))).toBe('bad_phone');
    expect(await code(repo.requestCode('+37491234567'))).toBe('ok');
    expect(await code(repo.verifyCode('+37491234567', '0000'))).toBe('bad_code');
    expect(await repo.getProfile()).toBeNull();
  });

  it('requires sign-in to book but not to browse', async () => {
    const venues = await repo.listVenues({});
    expect(venues).toHaveLength(8);
    const pitch = venues[0].venue.pitches[0];
    const hour = await freeHour(pitch.id, date);
    expect(await code(repo.createBooking({ pitchId: pitch.id, date, startHour: hour, hours: 1, weeks: 1 }))).toBe('not_signed_in');
  });

  it('only lists venues that are free at the requested time', async () => {
    const all = await repo.listVenues({ date, hour: 21 });
    for (const r of all) expect(r.freeHours).toContain(21);
    const indoor = await repo.listVenues({ cover: 'indoor' });
    expect(indoor.length).toBeGreaterThan(0);
    expect(indoor.every((r) => r.venue.pitches.some((p) => p.cover === 'indoor'))).toBe(true);
    expect(await repo.listVenues({ query: 'no such place' })).toEqual([]);
  });

  it('walks a request from player to owner and back', async () => {
    const me = await signIn('+37491000001', 'Aram');
    const venue = (await repo.listVenues({})).map((r) => r.venue).find((v) => !v.autoConfirm)!;
    const pitch = venue.pitches[0];
    const hour = await freeHour(pitch.id, date, 2);

    const res = await repo.createBooking({ pitchId: pitch.id, date, startHour: hour, hours: 2, weeks: 1 });
    const b = res.created[0];
    expect(b).toMatchObject({ status: 'pending', userId: me.id, customerName: 'Aram', seriesId: null });
    expect((await repo.getSlots(pitch.id, date)).find((s) => s.hour === hour + 1)?.state).toBe('mine');
    expect(await code(repo.createBooking({ pitchId: pitch.id, date, startHour: hour + 1, hours: 1, weeks: 1 }))).toBe('slot_taken');

    // Not the owner yet.
    expect(await code(repo.respondToBooking(b.id, true))).toBe('not_allowed');
    expect(await code(repo.listVenueBookings(venue.id, date, date))).toBe('not_allowed');

    await adoptSampleVenue();
    expect((await repo.listMyVenues()).map((v) => v.id)).toEqual([venue.id]);
    expect((await repo.listPendingRequests()).map((x) => x.id)).toEqual([b.id]);
    await repo.respondToBooking(b.id, true);
    expect((await repo.getBooking(b.id)).status).toBe('confirmed');
    expect(await code(repo.respondToBooking(b.id, false))).toBe('not_allowed');

    await repo.cancelBooking(b.id);
    expect((await repo.getSlots(pitch.id, date)).find((s) => s.hour === hour)?.state).toBe('free');
  });

  it('skips taken weeks of a series and cancels the rest together', async () => {
    await signIn('+37491000002', 'Davit');
    const venue = (await repo.listVenues({})).map((r) => r.venue).find((v) => v.autoConfirm)!;
    const pitch = venue.pitches[0];
    // Far enough ahead that the seed has no bookings there.
    const start = addDays(today(), 21);
    await repo.createBooking({ pitchId: pitch.id, date: addDays(start, 7), startHour: 20, hours: 1, weeks: 1 });

    const res = await repo.createBooking({ pitchId: pitch.id, date: start, startHour: 20, hours: 1, weeks: 3 });
    expect(res.created.map((b) => b.date)).toEqual([start, addDays(start, 14)]);
    expect(res.skippedDates).toEqual([addDays(start, 7)]);
    expect(new Set(res.created.map((b) => b.seriesId)).size).toBe(1);
    expect(res.created[0].status).toBe('confirmed');

    await repo.cancelBooking(res.created[0].id, true);
    const mine = await repo.listMyBookings();
    expect(mine.filter((b) => b.status === 'cancelled')).toHaveLength(2);
    expect(mine.filter((b) => b.status === 'confirmed')).toHaveLength(1);
  });

  it('lets an owner block time outside opening hours but not double book', async () => {
    await signIn('+37491000003', 'Owner');
    await adoptSampleVenue();
    const [venue] = await repo.listMyVenues();
    const pitch = venue.pitches[0];
    const day = addDays(today(), 22);

    const block = await repo.createManualBooking({ source: 'block', pitchId: pitch.id, date: day, startHour: 5, hours: 3, weeks: 1, note: 'turf repair' });
    expect(block.created[0]).toMatchObject({ source: 'block', priceAmd: 0, status: 'confirmed' });
    expect(await code(repo.createManualBooking({ source: 'manual', pitchId: pitch.id, date: day, startHour: 5, hours: 1, weeks: 1 }))).toBe('closed');

    const regular = await repo.createManualBooking({ source: 'manual', pitchId: pitch.id, date: day, startHour: 19, hours: 1, weeks: 4, customerName: 'Gor' });
    expect(regular.created).toHaveLength(4);
    expect(await code(repo.createManualBooking({ source: 'block', pitchId: pitch.id, date: day, startHour: 18, hours: 2, weeks: 1 }))).toBe('slot_taken');

    await repo.ownerSetStatus(regular.created[1].id, 'cancelled', true);
    const left = (await repo.listVenueBookings(venue.id, day, addDays(day, 28))).filter((b) => b.seriesId === regular.created[0].seriesId);
    expect(left.map((b) => b.status)).toEqual(['confirmed', 'cancelled', 'cancelled', 'cancelled']);
  });

  it('hands out copies, never references into the store', async () => {
    await signIn('+37491000004', 'Copy');
    const a = (await repo.listVenues({}))[0].venue;
    a.name = 'mutated';
    expect((await repo.getVenue(a.id)).name).not.toBe('mutated');
  });
});
