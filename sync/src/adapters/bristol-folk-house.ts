import { parse } from 'node-html-parser';
import type { Event, SourceAdapter } from '../types.js';
import { generateFingerprint } from '../dedupe.js';

const SOURCE_NAME = 'bristol-folk-house';
const VENUE_NAME = 'Bristol Folk House';
const BASE_URL = 'https://www.bristolfolkhouse.co.uk';

/** "19:00", "19:00 - 22:15" or "7:30pm" → hours and minutes */
function parseClock(text: string): { hours: number; minutes: number } | null {
  const match = text.match(/(\d{1,2})[:.](\d{2})\s*(am|pm)?/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === 'pm' && hours !== 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  return hours <= 23 && minutes <= 59 ? { hours, minutes } : null;
}

/**
 * Events from the Folk House "What's on" page (one page, no pagination).
 * Each event is an `<a data-event data-start="2027-03-19">` card with a
 * `[data-event-title]` and "Opening Times: 19:00 - 22:15".
 */
export function parseFolkHouseListing(html: string): Event[] {
  const root = parse(html);
  const events: Event[] = [];
  const seen = new Set<string>();

  for (const card of root.querySelectorAll('a[data-event]')) {
    const href = card.getAttribute('href');
    if (!href || seen.has(href)) continue;
    seen.add(href);

    const title = card.querySelector('[data-event-title]')?.text.trim();
    const dateMatch = card.getAttribute('data-start')?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!title || !dateMatch) continue;

    const [year, month, day] = dateMatch.slice(1).map((n) => parseInt(n, 10));
    const times = card.text.match(/Opening Times:\s*([^\n<]*)/i)?.[1] ?? '';
    const [startText, endText] = times.split(/\s*[-–]\s*/);
    const startClock = parseClock(startText ?? '') ?? { hours: 19, minutes: 0 };
    const start = new Date(year, month - 1, day, startClock.hours, startClock.minutes);

    // Ends are sometimes typos ("19:00 - 10:15"): keep only ones after the start
    const endClock = endText ? parseClock(endText) : null;
    const end = endClock ? new Date(year, month - 1, day, endClock.hours, endClock.minutes) : undefined;

    const eventUrl = href.startsWith('http') ? href : `${BASE_URL}${href}`;
    const event: Event = {
      title,
      start,
      end: end && end > start ? end : undefined,
      venue: VENUE_NAME,
      eventUrl,
      ticketsUrl: eventUrl,
      sourceId: href,
      canonicalUrl: eventUrl,
      source: SOURCE_NAME,
      fingerprint: '',
    };
    event.fingerprint = generateFingerprint(event);
    events.push(event);
  }

  return events;
}

/** Bristol Folk House: gigs, talks and shows from the "What's on" page */
export class BristolFolkHouseAdapter implements SourceAdapter {
  readonly name = SOURCE_NAME;

  async fetch(): Promise<Event[]> {
    const response = await fetch(`${BASE_URL}/whats-on`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });
    if (!response.ok) throw new Error(`Folk House returned ${response.status}`);
    return parseFolkHouseListing(await response.text());
  }
}
