/** 很短的提示音。浏览器拦住自动播放时就静音。 */

let ctx = null;
let ready = false;

function context() {
  if (!ready) return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ready = true;
  context();
}

function tone(freq, dur, type, gain) {
  const audio = context();
  if (!audio) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(amp);
  amp.connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playHop() {
  tone(520, 0.07, 'triangle', 0.04);
}

export function playDeliver() {
  tone(660, 0.12, 'sine', 0.05);
  setTimeout(() => tone(880, 0.16, 'sine', 0.04), 90);
}

export function playFail() {
  tone(180, 0.22, 'sawtooth', 0.03);
}
