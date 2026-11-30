/**
 * Demo catalogue. Every venue here is invented — names, addresses, phone
 * numbers and prices are placeholders for showing the product, not listings
 * of real businesses.
 */
import { openHours, totalPrice } from '@/domain/engine';
import { addDays } from '@/domain/time';
import type { Amenity, Booking, Cover, District, PitchFormat, Surface, Venue } from '@/domain/types';

export const DEMO_OWNER_ID = 'demo-owner';

type PitchSeed = [name: string, format: PitchFormat, surface: Surface, cover: Cover, base: number];

function venue(
  n: number,
  name: string,
  district: District,
  address: string,
  lat: number,
  lng: number,
  amenities: Amenity[],
  description: string,
  autoConfirm: boolean,
  closeWeekday: number,
  closeWeekend: number,
  pitches: PitchSeed[],
): Venue {
  const id = `v${n}`;
  return {
    id,
    ownerId: DEMO_OWNER_ID,
    name,
    district,
    address,
    lat,
    lng,
    phone: `+374 10 55 01 ${String(n).padStart(2, '0')}`,
    description,
    amenities,
    autoConfirm,
    published: true,
    pitches: pitches.map(([pname, format, surface, cover, base], i) => ({
      id: `${id}p${i + 1}`,
      venueId: id,
      name: pname,
      format,
      surface,
      cover,
      basePriceAmd: base,
      hours: [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        open: d >= 5 ? 10 : 9,
        close: d === 4 || d === 5 ? closeWeekend : closeWeekday,
      })),
      priceRules: [
        {
          id: `${id}p${i + 1}r1`,
          days: [0, 1, 2, 3, 4],
          fromHour: 18,
          toHour: 28,
          priceAmd: Math.round((base * 1.45) / 1000) * 1000,
        },
        {
          id: `${id}p${i + 1}r2`,
          days: [5, 6],
          fromHour: 10,
          toHour: 28,
          priceAmd: Math.round((base * 1.3) / 1000) * 1000,
        },
      ],
      active: true,
    })),
  };
}

export function seedVenues(): Venue[] {
  return [
    venue(1, 'Kaghni Arena', 'Kentron', 'Demo St. 12, Kentron', 40.1776, 44.5126,
      ['parking', 'changing_rooms', 'showers', 'lighting', 'heating', 'balls', 'bibs', 'cafe'],
      'Two indoor pitches with new turf in the city centre. Heated in winter.', true, 24, 26,
      [['Pitch A', '5x5', 'artificial', 'indoor', 16000], ['Pitch B', '6x6', 'artificial', 'indoor', 18000]]),
    venue(2, 'Arabkir Fives', 'Arabkir', 'Demo Ave. 48/2, Arabkir', 40.2068, 44.5021,
      ['parking', 'changing_rooms', 'lighting', 'balls'],
      'Three outdoor cages with floodlights, five minutes from Komitas Avenue.', false, 24, 26,
      [['Cage 1', '5x5', 'artificial', 'outdoor', 12000], ['Cage 2', '5x5', 'artificial', 'outdoor', 12000], ['Big pitch', '7x7', 'artificial', 'outdoor', 17000]]),
    venue(3, 'Davtashen Dome', 'Davtashen', 'Demo 4th St. 7, Davtashen', 40.2222, 44.4939,
      ['parking', 'changing_rooms', 'showers', 'lighting', 'heating', 'bibs'],
      'Air-dome pitch, playable in any weather.', true, 24, 24,
      [['Dome', '6x6', 'artificial', 'covered', 15000]]),
    venue(4, 'Avan Football Hall', 'Avan', 'Demo St. 35, Avan', 40.2193, 44.5712,
      ['parking', 'changing_rooms', 'showers', 'heating'],
      'Classic sports hall with parquet floor — futsal rules, futsal ball.', false, 23, 24,
      [['Hall', '5x5', 'parquet', 'indoor', 13000]]),
    venue(5, 'Malatia Goal Park', 'Malatia-Sebastia', 'Demo Hwy. 101, Malatia-Sebastia', 40.1737, 44.4439,
      ['parking', 'lighting', 'cafe', 'balls'],
      'The biggest pitch in the west of the city, plus two small ones.', false, 24, 26,
      [['North', '5x5', 'artificial', 'outdoor', 12000], ['South', '5x5', 'artificial', 'outdoor', 12000], ['Main', '8x8', 'artificial', 'outdoor', 18000]]),
    venue(6, 'Shengavit Sport Hub', 'Shengavit', 'Demo St. 19a, Shengavit', 40.1512, 44.4872,
      ['changing_rooms', 'lighting', 'balls', 'bibs'],
      'Neighbourhood pitch under a roof. Open late on Fridays and Saturdays.', true, 24, 26,
      [['Pitch', '5x5', 'rubber', 'covered', 12000]]),
    venue(7, 'Nor Nork Seven', 'Nor Nork', 'Demo Blvd. 3, Nor Nork', 40.1968, 44.5683,
      ['parking', 'changing_rooms', 'showers', 'lighting'],
      'Full-size seven-a-side pitch with stands.', false, 23, 24,
      [['Seven', '7x7', 'artificial', 'outdoor', 16000], ['Training', '5x5', 'artificial', 'outdoor', 12000]]),
    venue(8, 'Ajapnyak Indoor', 'Ajapnyak', 'Demo St. 60, Ajapnyak', 40.2011, 44.4655,
      ['parking', 'changing_rooms', 'heating', 'cafe'],
      'Warm indoor pitch with a café overlooking the game.', true, 24, 26,
      [['Indoor', '5x5', 'artificial', 'indoor', 15000]]),
  ];
}

/** Small deterministic generator so the demo calendar looks the same on every install. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const REGULARS = ['Arman', 'Tigran', 'Davit', 'Hayk', 'Narek', 'Gor', 'Aram', 'Vahe', 'Karen', 'Levon'];

/** Pre-fills the next two weeks so that evenings are busy and mornings mostly free. */
export function seedBookings(venues: Venue[], fromDate: string): Booking[] {
  const out: Booking[] = [];
  const rand = rng(20261130);
  let n = 0;
  for (const v of venues) {
    for (const p of v.pitches) {
      for (let d = 0; d < 14; d++) {
        const date = addDays(fromDate, d);
        for (const hour of openHours(p, date)) {
          const busy = hour >= 19 && hour < 23 ? 0.6 : hour >= 17 ? 0.3 : 0.08;
          if (rand() > busy) continue;
          out.push({
            id: `seed${++n}`,
            pitchId: p.id,
            venueId: v.id,
            userId: null,
            date,
            startHour: hour,
            hours: 1,
            status: 'confirmed',
            source: 'manual',
            priceAmd: totalPrice(p, date, hour, 1),
            customerName: REGULARS[Math.floor(rand() * REGULARS.length)],
            customerPhone: `+374 9${Math.floor(rand() * 9)} ${String(Math.floor(rand() * 1e6)).padStart(6, '0')}`,
            note: '',
            seriesId: null,
            createdAt: new Date(0).toISOString(),
            venueName: v.name,
            pitchName: p.name,
            venueAddress: v.address,
            venuePhone: v.phone,
          });
        }
      }
    }
  }
  return out;
}
