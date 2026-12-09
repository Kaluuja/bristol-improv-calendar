import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFolkHouseListing } from './adapters/bristol-folk-house.js';

const card = (href: string, start: string, title: string, times: string) => `
  <a class="relative" href="${href}" data-event data-start="${start}" data-end="">
    <div class="my-3 p-3">
      <p class="mb-3" data-event-title>${title}</p>
      <p class="text-lg">
        Date: Fri 19 Mar 2027
        <br>
        Opening Times: ${times}<br>
        Ticket price: 20 plus booking<br>
      </p>
    </div>
    <span class="button">View Event</span>
  </a>`;

test('reads Folk House cards: title, date, start and end', () => {
  const [event] = parseFolkHouseListing(card('/whats-on/andy-irvine-19-03-2027', '2027-03-19', 'Andy Irvine', '19:00 - 22:15'));
  assert.equal(event.title, 'Andy Irvine');
  assert.equal(event.eventUrl, 'https://www.bristolfolkhouse.co.uk/whats-on/andy-irvine-19-03-2027');
  assert.deepEqual([event.start.getFullYear(), event.start.getMonth(), event.start.getDate()], [2027, 2, 19]);
  assert.deepEqual([event.start.getHours(), event.start.getMinutes()], [19, 0]);
  assert.deepEqual([event.end!.getHours(), event.end!.getMinutes()], [22, 15]);
});

test('handles "7:30pm" and drops an end time before the start', () => {
  const events = parseFolkHouseListing(
    card('/whats-on/a', '2026-12-13', 'A', '7:30pm') + card('/whats-on/b', '2027-03-14', 'B', '19:00 - 10:15')
  );
  assert.deepEqual([events[0].start.getHours(), events[0].start.getMinutes()], [19, 30]);
  assert.equal(events[0].end, undefined);
  assert.equal(events[1].end, undefined);
});
