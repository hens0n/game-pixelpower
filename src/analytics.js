export const ANALYTICS_EVENTS = [
  'level_start',
  'level_win',
  'level_fail',
  'level_undo',
  'level_restart',
  'level_abandon',
  'daily_start',
  'daily_win',
  'daily_fail',
  'streak_extended',
  'streak_broken',
  'gallery_open',
  'sound_toggle',
];

export const MAX_BUFFER = 500;

function detectIsDev() {
  return Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV);
}

function createSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

let isDev = detectIsDev();
const sessionId = createSessionId();
const buffer = [];
const warnedUnknownEvents = new Set();

function installGlobal() {
  if (typeof window !== 'undefined') {
    window.__PIXELPOWER_ANALYTICS__ = {
      get events() {
        return getRecordedEvents();
      },
      track,
      getSessionId,
    };
  }
}

export function getSessionId() {
  return sessionId;
}

export function track(event, payload = {}) {
  if (!ANALYTICS_EVENTS.includes(event)) {
    const message = `unknown analytics event: "${event}"`;
    if (isDev) {
      throw new Error(message);
    }
    if (!warnedUnknownEvents.has(event)) {
      warnedUnknownEvents.add(event);
      // eslint-disable-next-line no-console
      console.warn('[analytics]', message);
    }
    return;
  }
  const entry = { event, payload, ts: Date.now(), session_id: sessionId };
  buffer.push(entry);
  if (buffer.length > MAX_BUFFER) {
    buffer.splice(0, buffer.length - MAX_BUFFER);
  }
  if (isDev) {
    // eslint-disable-next-line no-console
    console.debug('[analytics]', event, payload);
  }
}

export function getRecordedEvents() {
  return buffer.slice();
}

export function _setDevModeForTests(value) {
  isDev = value === undefined ? detectIsDev() : Boolean(value);
  warnedUnknownEvents.clear();
}

export function _resetForTests() {
  buffer.length = 0;
  warnedUnknownEvents.clear();
  isDev = detectIsDev();
}

installGlobal();
