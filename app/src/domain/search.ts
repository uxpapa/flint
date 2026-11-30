import { openHours, priceAt } from './engine';
import type { Pitch, Venue, VenueFilter } from './types';

export function pitchMatches(p: Pitch, f: VenueFilter): boolean {
  if (!p.active) return false;
  if (f.format && p.format !== f.format) return false;
  if (f.cover && p.cover !== f.cover) return false;
  return true;
}

/** Filters that need no availability data. */
export function venueMatches(v: Venue, f: VenueFilter): boolean {
  if (!v.published) return false;
  if (f.district && v.district !== f.district) return false;
  const q = f.query?.trim().toLowerCase();
  if (q && !`${v.name} ${v.address} ${v.district}`.toLowerCase().includes(q)) return false;
  return v.pitches.some((p) => pitchMatches(p, f));
}

/** Cheapest and most expensive hour across the matching pitches on a typical week. */
export function priceRange(v: Venue, f: VenueFilter, date: string): [number, number] {
  let min = Infinity;
  let max = 0;
  for (const p of v.pitches.filter((x) => pitchMatches(x, f))) {
    const hours = f.hour != null ? [f.hour] : openHours(p, date);
    for (const h of hours.length ? hours : [12]) {
      const price = priceAt(p, date, h);
      min = Math.min(min, price);
      max = Math.max(max, price);
    }
  }
  return [min === Infinity ? 0 : min, max];
}
