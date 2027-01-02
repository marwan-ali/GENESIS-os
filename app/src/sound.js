// Everything heard is made here, no audio files.
let ctx, out;
export let muted = false;
const on = () => ctx && !muted && ctx.state === "running";
export function unlock() {
  ctx ??= new AudioContext();
  out ??= (() => {
    const c = ctx.createDynamicsCompressor();
    c.connect(ctx.destination);
    return c;
  })();
  ctx.resume();
}
export function mute(v) {
  muted = v;
  if (v) window.speechSynthesis?.cancel();
}
function noise(length, shape, gain, filter) {
  const b = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  const s = ctx.createBufferSource(),
    g = ctx.createGain(),
    f = ctx.createBiquadFilter();
  s.buffer = b;
  f.type = filter[0];
  f.frequency.value = filter[1];
  g.gain.value = gain;
  s.connect(f).connect(g).connect(out);
  s.start();
}
export function tone(hz, s = 0.2, gain = 0.12, type = "sine") {
  if (!on()) return;
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime;
  o.type = type;
  o.frequency.value = Math.max(20, Math.min(12000, hz));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + s);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + s);
}
export function shot() {
  if (!on()) return;
  noise(0.9, (k) => Math.exp(-k * 22) + 0.16 * Math.exp(-k * 5), 1.2, [
    "lowpass",
    5200,
  ]);
  tone(70, 0.25, 0.6);
}
export function glass() {
  if (!on()) return;
  noise(0.5, (k) => Math.exp(-k * 9) * (Math.random() > 0.6 ? 1 : 0.2), 0.5, [
    "highpass",
    3200,
  ]);
}
export function click() {
  if (on()) noise(0.04, (k) => Math.exp(-k * 20), 0.5, ["bandpass", 2600]);
}
export function thud() {
  if (on()) noise(0.25, (k) => Math.exp(-k * 12), 0.8, ["lowpass", 180]);
}
export function voice(text, pitch) {
  const s = window.speechSynthesis;
  if (muted || !s || s.pending) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ar";
  u.pitch = pitch;
  s.speak(u);
}
export const thunder = () => {
  for (const [hz, s] of [
    [46, 2.6],
    [61, 2],
    [38, 3.2],
  ])
    tone(hz, s, 0.22, "sawtooth");
};
