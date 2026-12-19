// Tiny WebAudio engine: a propeller hum that follows the throttle,
// a chime for rings, a thud for arrivals. No audio files, all synthesized.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = "sawtooth";
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function engineSound(throttle, speed, running) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  const rpm = running ? 42 + throttle * 88 + speed * 0.22 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(rpm, 1), t, 0.08);
  engineGain.gain.setTargetAtTime(muted || !running ? 0 : 0.016 + throttle * 0.05, t, 0.1);
}

function tone(freq, when, dur, type = "sine", vol = 0.12) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, ctx.currentTime + when);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + when);
  osc.stop(ctx.currentTime + when + dur + 0.02);
}

export function ringChime(quality) {
  tone(880, 0, 0.35);
  tone(quality > 0.7 ? 1568 : 1175, 0.09, 0.45);
}

export function touchdownThud(hard) {
  tone(hard ? 58 : 74, 0, 0.4, "triangle", 0.22);
}

export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.55, "triangle", 0.14));
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
