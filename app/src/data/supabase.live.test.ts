/**
 * Contract test: runs the Supabase adapter against a real Postgres + PostgREST
 * with the project's migration applied. Skipped unless LIVE_URL is set —
 * start everything with `supabase/tests/live.sh`.
 */
import { createHmac } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { addDays, today, weekday } from '@/domain/time';
import { AppError } from '@/domain/types';

import { createSupabaseRepository, type FixedSession } from './supabase';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

const URL = process.env.LIVE_URL;
const SECRET = process.env.LIVE_JWT_SECRET ?? '';
const [PLAYER, OTHER, OWNER] = (process.env.LIVE_USERS ?? ',,').split(',');

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(claims: object): string {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`;
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
const session = (userId: string): FixedSession => ({
  userId,
  accessToken: jwt({ role: 'authenticated', sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }),
});

let current: FixedSession | null = null;
const as = (userId: string | null) => (current = userId ? session(userId) : null);
const repo = URL ? createSupabaseRepository(URL, jwt({ role: 'anon' }), () => current) : null!;

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof AppError ? e.code : `not an AppError: ${String(e)}`;
  }
};

/** A date 3–9 days ahead that falls on the given weekday (0 = Monday). */
const next = (day: number) => {
  let d = addDays(today(), 3);
  while (weekday(d) !== day) d = addDays(d, 1);
  return d;
};

describe.skipIf(!URL)('Supabase adapter against the real schema', () => {
  it('lets a signed-out visitor browse and see availability', async () => {
    as(null);
    const all = await repo.listVenues({});
    expect(all.length).toBeGreaterThanOrEqual(7);
    const v = all[0].venue;
    expect(v.pitches.length).toBeGreaterThan(0);
    expect(v.pitches[0].hours).toHaveLength(7);
    expect(all[0].minPriceAmd).toBeGreaterThan(0);
    expect(all[0].freeHours).toBeNull();

    const filtered = await repo.listVenues({ district: v.district, date: next(2), hour: 12 });
    expect(filtered.every((r) => r.venue.district === v.district)).toBe(true);
    expect(filtered.every((r) => r.freeHours?.includes(12))).toBe(true);

    const venue = await repo.getVenue(v.id);
    expect(venue.name).toBe(v.name);
    expect(venue.pitches[0].priceRules.length).toBeGreaterThan(0);

    const slots = await repo.getSlots(venue.pitches[0].id, next(2));
    expect(slots.length).toBeGreaterThan(5);
    expect(slots[0]).toMatchObject({ state: 'free' });
    expect(slots[0].priceAmd).toBeGreaterThan(0);

    expect(await repo.getProfile()).toBeNull();
    expect(await code(repo.createBooking({ pitchId: venue.pitches[0].id, date: next(2), startHour: 12, hours: 1, weeks: 1 }))).toBe('not_signed_in');
    expect(await code(repo.listMyBookings())).toBe('not_signed_in');
  });

  it('runs the whole owner and player journey', async () => {
    // Owner sets up a venue with a pitch and a peak price.
    as(OWNER);
    const owner = await repo.updateProfile({ fullName: 'Olga Owner', isOwner: true });
    expect(owner).toMatchObject({ fullName: 'Olga Owner', isOwner: true });
    expect(owner.phone).toMatch(/^\+374/);

    const venue = await repo.saveVenue({
      name: 'Contract Test Arena',
      district: 'Arabkir',
      address: '1 Test St.',
      lat: null,
      lng: null,
      phone: '+37410000000',
      description: '',
      amenities: ['parking', 'lighting'],
      autoConfirm: false,
      published: true,
    });
    expect(venue.ownerId).toBe(OWNER);
    expect(venue.amenities).toEqual(['parking', 'lighting']);

    const hours = Array.from({ length: 7 }, () => ({ open: 9, close: 26 }));
    let pitch = await repo.savePitch({
      venueId: venue.id,
      name: 'Main',
      format: '5x5',
      surface: 'artificial',
      cover: 'indoor',
      basePriceAmd: 10000,
      hours,
      priceRules: [
        { id: '', days: [0, 1, 2, 3, 4, 5, 6], fromHour: 18, toHour: 26, priceAmd: 15000 },
        { id: '', days: [0, 1, 2, 3, 4, 5, 6], fromHour: 20, toHour: 22, priceAmd: 20000 },
      ],
      active: true,
    });
    expect(pitch.priceRules.map((r) => r.priceAmd)).toEqual([15000, 20000]);

    // Editing replaces the rules and keeps their order.
    pitch = await repo.savePitch({ ...pitch, name: 'Main pitch', priceRules: [...pitch.priceRules].reverse() });
    expect(pitch.name).toBe('Main pitch');
    expect(pitch.priceRules.map((r) => r.priceAmd)).toEqual([20000, 15000]);
    pitch = await repo.savePitch({ ...pitch, priceRules: [...pitch.priceRules].reverse() });

    expect((await repo.listMyVenues()).map((v) => v.id)).toContain(venue.id);
    await repo.saveVenue({ ...venue, id: venue.id, description: 'Edited' });
    expect((await repo.getVenue(venue.id)).description).toBe('Edited');

    // Another user cannot touch it.
    as(OTHER);
    expect(await code(repo.saveVenue({ ...venue, id: venue.id, name: 'Hijacked' }))).not.toBe('ok');
    expect((await repo.getVenue(venue.id)).name).toBe('Contract Test Arena');
    expect(await code(repo.createManualBooking({ source: 'manual', pitchId: pitch.id, date: next(1), startHour: 10, hours: 1, weeks: 1 }))).toBe('not_allowed');

    // Player books a weekly game; the owner has a regular in week 2.
    const date = next(3);
    as(OWNER);
    const regular = await repo.createManualBooking({
      source: 'manual',
      pitchId: pitch.id,
      date: addDays(date, 7),
      startHour: 21,
      hours: 1,
      weeks: 1,
      customerName: 'Regular',
      customerPhone: '+37491000000',
    });
    expect(regular.created[0]).toMatchObject({ status: 'confirmed', source: 'manual', userId: null, customerName: 'Regular' });

    as(PLAYER);
    await repo.updateProfile({ fullName: 'Pavel Player' });
    const res = await repo.createBooking({ pitchId: pitch.id, date, startHour: 20, hours: 2, weeks: 3, note: 'bibs please' });
    expect(res.created).toHaveLength(2);
    expect(res.skippedDates).toEqual([addDays(date, 7)]);
    const mine = res.created[0];
    expect(mine).toMatchObject({
      status: 'pending',
      source: 'app',
      userId: PLAYER,
      date,
      startHour: 20,
      hours: 2,
      priceAmd: 40000,
      customerName: 'Pavel Player',
      note: 'bibs please',
      venueName: 'Contract Test Arena',
      pitchName: 'Main pitch',
    });
    expect(mine.seriesId).toBeTruthy();

    const slots = await repo.getSlots(pitch.id, date);
    expect(slots.find((s) => s.hour === 20)?.state).toBe('mine');
    expect(slots.find((s) => s.hour === 19)).toMatchObject({ state: 'free', priceAmd: 15000 });
    expect((await repo.listMyBookings()).map((b) => b.id)).toEqual(expect.arrayContaining(res.created.map((b) => b.id)));
    expect((await repo.getBooking(mine.id)).id).toBe(mine.id);

    // Someone else sees the slot as taken, cannot book it or read the booking.
    as(OTHER);
    expect((await repo.getSlots(pitch.id, date)).find((s) => s.hour === 21)?.state).toBe('taken');
    expect(await code(repo.createBooking({ pitchId: pitch.id, date, startHour: 21, hours: 1, weeks: 1 }))).toBe('slot_taken');
    expect(await code(repo.createBooking({ pitchId: pitch.id, date, startHour: 7, hours: 1, weeks: 1 }))).toBe('closed');
    expect(await code(repo.createBooking({ pitchId: pitch.id, date: addDays(today(), -1), startHour: 12, hours: 1, weeks: 1 }))).toBe('in_past');
    expect(await code(repo.getBooking(mine.id))).toBe('not_found');
    expect(await repo.listMyBookings()).toEqual([]);
    expect(await code(repo.cancelBooking(mine.id))).toBe('not_found');
    expect(await code(repo.respondToBooking(mine.id, true))).toBe('not_allowed');

    // Owner sees the requests with the customer's phone and confirms one.
    as(OWNER);
    const requests = await repo.listPendingRequests();
    expect(requests.map((b) => b.id).sort()).toEqual(res.created.map((b) => b.id).sort());
    expect(requests[0].customerPhone).toMatch(/^\+374/);
    await repo.respondToBooking(mine.id, true);
    expect((await repo.getBooking(mine.id)).status).toBe('confirmed');
    const day = await repo.listVenueBookings(venue.id, date, date);
    expect(day.map((b) => b.id)).toEqual([mine.id]);

    const block = await repo.createManualBooking({ source: 'block', pitchId: pitch.id, date, startHour: 3, hours: 5, weeks: 1, note: 'maintenance' });
    expect(block.created[0]).toMatchObject({ source: 'block', priceAmd: 0, hours: 5 });
    await repo.ownerSetStatus(block.created[0].id, 'cancelled');
    expect((await repo.getBooking(block.created[0].id)).status).toBe('cancelled');

    // Player cancels the rest of the series; the slot is free again.
    as(PLAYER);
    await repo.cancelBooking(mine.id, true);
    expect((await repo.listMyBookings()).every((b) => b.status === 'cancelled')).toBe(true);
    expect((await repo.getSlots(pitch.id, date)).find((s) => s.hour === 20)?.state).toBe('free');
    expect(await code(repo.cancelBooking(mine.id))).toBe('not_allowed');
  });
});
