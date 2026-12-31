import { strict as assert } from 'node:assert';
import { test, beforeEach } from 'node:test';
import {
  ANALYTICS_EVENTS,
  track,
  getRecordedEvents,
  getSessionId,
  _resetForTests,
  _setDevModeForTests,
  MAX_BUFFER,
} from './analytics.js';

beforeEach(() => _resetForTests());

test('ANALYTICS_EVENTS includes all spec events', () => {
  const expected = [
    'level_start', 'level_win', 'level_fail', 'level_undo',
    'level_restart', 'level_abandon',
    'daily_start', 'daily_win', 'daily_fail',
    'streak_extended', 'streak_broken',
    'gallery_open', 'sound_toggle',
  ];
  for (const ev of expected) {
    assert.ok(ANALYTICS_EVENTS.includes(ev), `missing ${ev}`);
  }
});

test('track records whitelisted events with default payload and session_id', () => {
  track('level_start', { levelIndex: 0, mode: 'campaign' });
  track('gallery_open');
  const recorded = getRecordedEvents();
  assert.equal(recorded.length, 2);
  assert.equal(recorded[0].event, 'level_start');
  assert.deepEqual(recorded[0].payload, { levelIndex: 0, mode: 'campaign' });
  assert.equal(typeof recorded[0].ts, 'number');
  assert.equal(recorded[0].session_id, getSessionId());
  assert.ok(typeof recorded[0].session_id === 'string' && recorded[0].session_id.length > 0);
  assert.equal(recorded[1].event, 'gallery_open');
  assert.deepEqual(recorded[1].payload, {});
  assert.equal(recorded[1].session_id, recorded[0].session_id);
});

test('track throws in dev on unknown event names', () => {
  _setDevModeForTests(true);
  assert.throws(() => track('made_up_event', {}), /unknown analytics event/i);
});

test('track warns once and drops unknown events in prod', () => {
  _setDevModeForTests(false);
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    track('made_up_event', { foo: 1 });
    track('made_up_event', { foo: 2 });
    assert.equal(getRecordedEvents().length, 0);
    assert.equal(warnings.length, 1);
    assert.match(String(warnings[0].join(' ')), /unknown analytics event/i);
  } finally {
    console.warn = origWarn;
  }
});

test('getRecordedEvents returns an empty array when nothing tracked', () => {
  assert.deepEqual(getRecordedEvents(), []);
});

test('getRecordedEvents returns a copy that cannot mutate the internal buffer', () => {
  track('level_start', { levelIndex: 0, mode: 'campaign' });
  const events = getRecordedEvents();
  events.push({ event: 'bogus', payload: {}, ts: 0 });
  assert.equal(getRecordedEvents().length, 1);
});

test('ring buffer caps at MAX_BUFFER entries', () => {
  for (let i = 0; i < MAX_BUFFER + 50; i++) {
    track('level_start', { levelIndex: i, mode: 'campaign' });
  }
  const events = getRecordedEvents();
  assert.equal(events.length, MAX_BUFFER);
  assert.equal(events[0].payload.levelIndex, 50);
});

test('window.__PIXELPOWER_ANALYTICS__.events returns a defensive copy via getter', async () => {
  const savedWindow = globalThis.window;
  globalThis.window = {};
  try {
    const mod = await import(`./analytics.js?cacheBust=${Math.random()}`);
    assert.ok(globalThis.window.__PIXELPOWER_ANALYTICS__);
    mod.track('sound_toggle', { muted: true });
    const eventsCopy = globalThis.window.__PIXELPOWER_ANALYTICS__.events;
    assert.equal(eventsCopy.length, 1);
    eventsCopy.push({ event: 'tampered', payload: {}, ts: 0 });
    assert.equal(globalThis.window.__PIXELPOWER_ANALYTICS__.events.length, 1);
    assert.equal(globalThis.window.__PIXELPOWER_ANALYTICS__.getSessionId(), mod.getSessionId());
  } finally {
    globalThis.window = savedWindow;
  }
});
