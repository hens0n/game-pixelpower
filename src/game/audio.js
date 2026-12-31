/**
 * Shared singleton Web Audio synthesizer for Pixel Power.
 * Zero external dependencies. Reuses a single AudioContext across all scenes
 * and suspends cleanly on blur/hidden tab rather than recreating it.
 */

const MUTE_STORAGE_KEY = 'pixelpower-sound-muted';
const MASTER_VOLUME = 0.09;

let audioContext = null;
let masterGain = null;
let noiseBuffer = null;
let lifecycleBound = false;
let customMuteGetter = null;
let customMuteSetter = null;
let memoryMuted = null;

function readStoredMute() {
  if (customMuteGetter) {
    try {
      return Boolean(customMuteGetter());
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return Boolean(memoryMuted);
}

function writeStoredMute(muted) {
  const value = Boolean(muted);
  memoryMuted = value;
  if (customMuteSetter) {
    try {
      customMuteSetter(value);
      return;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUTE_STORAGE_KEY, value ? '1' : '0');
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

/**
 * Optional hook allowing gameState.js (or tests) to back mute persistence.
 */
export function setMutePersistence(getter, setter) {
  customMuteGetter = typeof getter === 'function' ? getter : null;
  customMuteSetter = typeof setter === 'function' ? setter : null;
  memoryMuted = readStoredMute();
  syncMasterGain();
}

function syncMasterGain() {
  if (!masterGain || !audioContext) {
    return;
  }
  const target = isMuted() ? 0 : MASTER_VOLUME;
  masterGain.gain.setValueAtTime(target, audioContext.currentTime);
}

function bindLifecycleListeners() {
  if (lifecycleBound || typeof window === 'undefined') {
    return;
  }
  lifecycleBound = true;

  window.addEventListener('blur', () => {
    suspendAudio();
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        suspendAudio();
      }
    });
  }
}

function ensureContext() {
  if (typeof window === 'undefined') {
    return null;
  }

  bindLifecycleListeners();

  if (audioContext) {
    return audioContext;
  }

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    return null;
  }

  try {
    audioContext = new AudioContextClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = isMuted() ? 0 : MASTER_VOLUME;
    masterGain.connect(audioContext.destination);
    return audioContext;
  } catch {
    return null;
  }
}

function ensureNoiseBuffer(context) {
  if (noiseBuffer) {
    return noiseBuffer;
  }
  const length = Math.floor(context.sampleRate * 0.25);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return noiseBuffer;
}

function playTone(context, {
  frequency = 440,
  type = 'sine',
  duration = 0.12,
  volume = 0.25,
  attack = 0.005,
  release = 0.08,
  delay = 0,
  frequencyEnd = null,
}) {
  if (!masterGain) {
    return;
  }
  const now = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, frequency), now);
  if (frequencyEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, frequencyEnd), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + release);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration + release + 0.02);
}

function playNoiseBurst(context, {
  duration = 0.08,
  volume = 0.16,
  filterType = 'bandpass',
  frequency = 1800,
  frequencyEnd = null,
  q = 1.6,
  delay = 0,
}) {
  if (!masterGain) {
    return;
  }
  const now = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = ensureNoiseBuffer(context);

  const filter = context.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(80, frequency), now);
  if (frequencyEnd !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequencyEnd), now + duration);
  }
  filter.Q.setValueAtTime(q, now);

  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start(now);
  source.stop(now + duration + 0.02);
}

export function isMuted() {
  if (memoryMuted === null) {
    memoryMuted = readStoredMute();
  }
  return memoryMuted;
}

export function setMuted(muted) {
  writeStoredMute(muted);
  syncMasterGain();
  return memoryMuted;
}

export function toggleMuted() {
  const next = !isMuted();
  setMuted(next);
  if (!next) {
    unlockAudio();
    playSfx('select');
  }
  return next;
}

export function suspendAudio() {
  if (audioContext && audioContext.state === 'running') {
    audioContext.suspend().catch(() => {});
  }
}

/**
 * Safely creates/resumes the shared AudioContext on a user gesture.
 */
export function unlockAudio() {
  const context = ensureContext();
  if (!context) {
    return null;
  }
  syncMasterGain();
  if (context.state === 'suspended' && !isMuted()) {
    context.resume().catch(() => {});
  }
  return context;
}

/**
 * Plays a synthesized sound effect.
 * Supported types: 'select', 'launch', 'shot', 'pop', 'blocked', 'queue',
 * 'crack', 'power', 'thaw', 'star', 'win', 'lose'.
 *
 * Options:
 * - `combo`: non-negative integer for rising pitch escalation on `'pop'`.
 * - `index`: 0, 1, or 2 for ascending reward chime on `'star'`.
 */
export function playSfx(type, opts = {}) {
  if (isMuted()) {
    return;
  }
  const context = unlockAudio();
  if (!context || !masterGain) {
    return;
  }

  switch (type) {
    case 'select':
      playTone(context, { frequency: 540, type: 'triangle', duration: 0.05, volume: 0.14, frequencyEnd: 640 });
      break;

    case 'launch':
      playTone(context, { frequency: 280, type: 'square', duration: 0.08, volume: 0.18, frequencyEnd: 180 });
      playTone(context, { frequency: 520, type: 'triangle', duration: 0.1, volume: 0.12, frequencyEnd: 420 });
      break;

    case 'shot':
      playTone(context, { frequency: 880, type: 'square', duration: 0.04, volume: 0.09, frequencyEnd: 540 });
      break;

    case 'pop': {
      const combo = Math.max(0, Math.min(12, Number(opts.combo) || 0));
      const mult = Math.pow(2, combo / 12);
      playTone(context, {
        frequency: 660 * mult,
        type: 'triangle',
        duration: 0.06,
        volume: 0.14,
        frequencyEnd: 240 * mult,
      });
      playTone(context, {
        frequency: 990 * mult,
        type: 'sine',
        duration: 0.04,
        volume: 0.08,
        frequencyEnd: 780 * mult,
      });
      break;
    }

    case 'blocked':
      playTone(context, { frequency: 240, type: 'square', duration: 0.04, volume: 0.06, frequencyEnd: 200 });
      playTone(context, { frequency: 180, type: 'triangle', duration: 0.06, volume: 0.06, frequencyEnd: 150, delay: 0.03 });
      break;

    case 'queue':
      playTone(context, { frequency: 360, type: 'sine', duration: 0.05, volume: 0.09, frequencyEnd: 420 });
      playTone(context, { frequency: 480, type: 'sine', duration: 0.06, volume: 0.08, frequencyEnd: 560, delay: 0.035 });
      break;

    case 'crack':
      playNoiseBurst(context, { duration: 0.075, volume: 0.22, filterType: 'bandpass', frequency: 2400, frequencyEnd: 950, q: 2.2 });
      playTone(context, { frequency: 1120, type: 'triangle', duration: 0.045, volume: 0.11, frequencyEnd: 480 });
      playTone(context, { frequency: 1680, type: 'sine', duration: 0.03, volume: 0.06, frequencyEnd: 1200, delay: 0.015 });
      break;

    case 'power':
      playTone(context, { frequency: 190, type: 'sawtooth', duration: 0.18, volume: 0.2, frequencyEnd: 55 });
      playNoiseBurst(context, { duration: 0.22, volume: 0.24, filterType: 'lowpass', frequency: 3200, frequencyEnd: 380, q: 0.9 });
      playTone(context, { frequency: 523.25, type: 'triangle', duration: 0.14, volume: 0.12, frequencyEnd: 1046.5, delay: 0.03 });
      playTone(context, { frequency: 783.99, type: 'sine', duration: 0.18, volume: 0.1, frequencyEnd: 1567.98, delay: 0.06 });
      break;

    case 'thaw':
      playNoiseBurst(context, { duration: 0.09, volume: 0.12, filterType: 'highpass', frequency: 3600, frequencyEnd: 6200, q: 1.4 });
      playTone(context, { frequency: 880, type: 'sine', duration: 0.08, volume: 0.11, frequencyEnd: 1320 });
      playTone(context, { frequency: 1318.5, type: 'triangle', duration: 0.11, volume: 0.09, frequencyEnd: 1760, delay: 0.045 });
      break;

    case 'star': {
      const idx = Math.max(0, Math.min(2, Number(opts.index) || 0));
      const notes = [587.33, 739.99, 880];
      const base = notes[idx];
      playTone(context, { frequency: base, type: 'triangle', duration: 0.12, volume: 0.15, release: 0.18 });
      playTone(context, { frequency: base * 1.5, type: 'sine', duration: 0.14, volume: 0.09, release: 0.22, delay: 0.035 });
      break;
    }

    case 'win':
      playTone(context, { frequency: 523.25, type: 'triangle', duration: 0.1, volume: 0.14, frequencyEnd: 523.25, delay: 0 });
      playTone(context, { frequency: 659.25, type: 'triangle', duration: 0.11, volume: 0.14, frequencyEnd: 659.25, delay: 0.09 });
      playTone(context, { frequency: 783.99, type: 'triangle', duration: 0.13, volume: 0.14, frequencyEnd: 783.99, delay: 0.18 });
      playTone(context, { frequency: 1046.5, type: 'sine', duration: 0.26, volume: 0.16, release: 0.24, delay: 0.27 });
      break;

    case 'lose':
      playTone(context, { frequency: 320, type: 'sawtooth', duration: 0.14, volume: 0.14, frequencyEnd: 220, delay: 0 });
      playTone(context, { frequency: 220, type: 'sawtooth', duration: 0.2, volume: 0.12, frequencyEnd: 140, delay: 0.12 });
      break;

    default:
      break;
  }
}
