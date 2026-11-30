// Звуците се генерират в браузъра, така че няма аудио файлове и права по тях.
let ctx = null;
let ambient = null;

function context() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.2, glideTo = null) {
  const c = context();
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime + start;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.5);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function howl() {
  tone(220, 0, 2.4, 'triangle', 0.25, 520);
  tone(330, 0.1, 2.2, 'sine', 0.1, 780);
}

export function morning() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.18, 0.7, 'sine', 0.18));
}

export function alarm() {
  [0, 0.35, 0.7].forEach((t) => tone(880, t, 0.25, 'square', 0.15));
}

export function ambientOn() { return Boolean(ambient); }

// Нощен вятър: филтриран шум с бавна модулация.
export function toggleAmbient() {
  if (ambient) {
    ambient.src.stop();
    ambient.lfo.stop();
    ambient = null;
    return false;
  }
  const c = context();
  const buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  const lfo = c.createOscillator();
  const depth = c.createGain();
  lfo.frequency.value = 0.12;
  depth.gain.value = 300;
  lfo.connect(depth).connect(filter.frequency);
  const g = c.createGain();
  g.gain.value = 0.5;
  src.connect(filter).connect(g).connect(c.destination);
  src.start();
  lfo.start();
  ambient = { src, lfo };
  return true;
}

// Някои браузъри зареждат гласовете със закъснение; извикването ги подканва.
if ('speechSynthesis' in window) speechSynthesis.getVoices();

export function bulgarianVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices().filter((v) => /^bg([-_]|$)/i.test(v.lang));
  return voices.find((v) => /natural|online/i.test(v.name)) || voices[0] || null;
}

// Връща 'ok', 'unsupported' или 'novoice' (има гласове, но нито един български).
export function speak(text) {
  if (!('speechSynthesis' in window)) return 'unsupported';
  const voice = bulgarianVoice();
  // Празен списък не е доказателство: някои телефони го връщат, но четат.
  if (!voice && speechSynthesis.getVoices().length) return 'novoice';
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'bg-BG';
  if (voice) u.voice = voice;
  u.rate = 0.9;
  speechSynthesis.speak(u);
  return 'ok';
}
