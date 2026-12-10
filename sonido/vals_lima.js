// «Querida Lima» — vals lento original para la segunda carta.
// Melodía, armonía y arreglo propios (La menor, 3/4, 96 negras por minuto). Dos guitarras y nada más:
// una lleva el bajo y el «tundete» del vals criollo, muy quedo; la otra canta.
// Todo se sintetiza aquí. No usa grabaciones ni muestras de nadie.
//
//   deno run --allow-write=sonido sonido/vals_lima.js sonido/querida_lima.wav

const SR = 44100;
const OUT = Deno.args[0] || 'querida_lima.wav';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const rand = rng(20261209);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* ---------- Tiempo: 40 compases de 3/4, con ritardando al final ---------- */
const BPM = 96, BAR = 3 * 60 / BPM, NB = 40;
const barDur = new Array(NB).fill(BAR);
barDur[36] = BAR * 1.03; barDur[37] = BAR * 1.1; barDur[38] = BAR * 1.24; barDur[39] = BAR * 1.3;
const barStart = []; let acc = 0.4;
for (let b = 0; b < NB; b++) { barStart[b] = acc; acc += barDur[b]; }
const TOTAL = acc + 3.4;
const N = Math.ceil(TOTAL * SR);
const at = (b, s8) => barStart[b] + (s8 / 6) * barDur[b];        // posición en corcheas dentro del compás

const dryL = new Float32Array(N), dryR = new Float32Array(N), send = new Float32Array(N);

/* ---------- Cuerda pulsada: suma de armónicos que se apagan (los agudos, antes) ---------- */
const scratch = new Float32Array(SR * 6);
function pluck(t0, f, dur, amp, o) {
  const n0 = Math.floor(t0 * SR);
  const len = Math.min(Math.floor(dur * SR), N - n0, scratch.length);
  if (len <= 2 || n0 < 0) return;
  scratch.fill(0, 0, len);
  const K = Math.min(o.K, Math.floor(0.42 * SR / f));
  for (let k = 1; k <= K; k++) {
    const a = amp * Math.sin(Math.PI * k * o.pos) / Math.pow(k, 1.25);
    if (Math.abs(a) < amp * 0.002) continue;
    const fk = k * f * Math.sqrt(1 + 0.00015 * k * k);
    const r = Math.exp(-o.decay * (1 + o.damp * k * k) / SR), w = 2 * Math.PI * fk / SR;
    const c1 = 2 * r * Math.cos(w), c2 = r * r;
    let p2 = 0, p1 = a * r * Math.sin(w);
    scratch[1] += p1;
    for (let n = 2; n < len; n++) { const y = c1 * p1 - c2 * p2; scratch[n] += y; p2 = p1; p1 = y; }
  }
  const rel = Math.min(len, Math.floor(0.04 * SR));
  for (let i = 0; i < rel; i++) scratch[len - 1 - i] *= i / rel;
  const gl = Math.cos((o.pan + 1) * Math.PI / 4), gr = Math.sin((o.pan + 1) * Math.PI / 4);
  for (let n = 0; n < len; n++) { const y = scratch[n]; dryL[n0 + n] += y * gl; dryR[n0 + n] += y * gr; send[n0 + n] += y * o.send; }
}
const BAJO   = { pos: 0.3,  decay: 1.7, damp: 0.03,  K: 18, pan: -0.12, send: 0.1 };
const ACORDE = { pos: 0.24, decay: 3.4, damp: 0.03,  K: 16, pan: -0.34, send: 0.16 };
const CANTO  = { pos: 0.19, decay: 2.2, damp: 0.014, K: 26, pan: 0.26,  send: 0.34 };
const j = (ms) => (rand() - 0.5) * ms / 1000;                     // la mano no es un reloj

/* ---------- Armonía ---------- */
const CH = {
  Am: { b: [45, 52], v: [57, 60, 64] }, A7: { b: [45, 49], v: [55, 61, 64] }, Dm: { b: [50, 45], v: [57, 62, 65] },
  E7: { b: [40, 47], v: [56, 62, 64] }, G7: { b: [43, 50], v: [55, 59, 65] }, C: { b: [48, 43], v: [55, 60, 64] },
};
const PH_A  = ['Am', 'Am', 'Dm', 'Dm', 'E7', 'E7', 'Am', 'Am'];
const PH_A2 = ['Am', 'A7', 'Dm', 'Dm', 'G7', 'C', 'E7', 'Am'];
const PH_B  = ['C', 'C', 'G7', 'G7', 'E7', 'E7', 'Am', 'Am'];
const chords = ['Am', 'Am', 'E7', 'Am', ...PH_A, ...PH_A2, ...PH_B, ...PH_A2, 'Dm', 'E7', 'Am', 'Am'];

/* ---------- Melodía (original). Cada compás: [nota MIDI o null, duración en corcheas] ---------- */
const Gs4 = 68, A4 = 69, B4 = 71, C5 = 72, Cs5 = 73, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81;
const TEMA_A = [
  [[E5, 4], [A5, 2]], [[G5, 2], [F5, 2], [E5, 2]], [[F5, 4], [D5, 2]], [[F5, 2], [E5, 2], [D5, 2]],
  [[E5, 3], [D5, 1], [B4, 2]], [[D5, 2], [C5, 2], [B4, 2]], [[C5, 4], [A4, 2]], [[A4, 4], [null, 2]],
];
const TEMA_A2 = [
  [[E5, 4], [A5, 2]], [[G5, 2], [E5, 2], [Cs5, 2]], [[D5, 4], [F5, 2]], [[A5, 4], [F5, 2]],
  [[G5, 3], [F5, 1], [D5, 2]], [[E5, 4], [C5, 2]], [[D5, 2], [B4, 2], [Gs4, 2]], [[A4, 4], [null, 2]],
];
const TEMA_B = [
  [[G5, 4], [E5, 2]], [[G5, 2], [A5, 2], [G5, 2]], [[F5, 4], [D5, 2]], [[F5, 2], [G5, 2], [F5, 2]],
  [[E5, 4], [B4, 2]], [[D5, 2], [E5, 2], [D5, 2]], [[C5, 2], [B4, 2], [A4, 2]], [[A4, 4], [null, 2]],
];
const FINAL = [[[F5, 2], [E5, 2], [D5, 2]], [[E5, 2], [D5, 2], [B4, 2]], [[A4, 12]]];

function frase(startBar, tema, vel, octava = 0, terceras = false) {
  tema.forEach((bar, i) => {
    let s = 0;
    for (const [m, len] of bar) {
      if (m !== null) {
        const b = startBar + i, t = at(b, s) + j(14);
        const end = at(Math.min(NB - 1, b + Math.floor((s + len) / 6)), (s + len) % 6);
        const dur = Math.max(0.5, (end - at(b, s)) * 1.35 + 0.5);
        const v = vel * (s === 0 ? 1 : 0.84) * (0.9 + 0.2 * rand());
        pluck(t, hz(m + octava), dur, 0.15 * v, CANTO);
        if (terceras && len >= 4) pluck(t + 0.012, hz(m + octava - (m === E5 || m === A5 || m === B4 ? 4 : 3)), dur, 0.07 * v, { ...CANTO, pan: 0.1 });
      }
      s += len;
    }
  });
}

/* ---------- Arreglo ---------- */
const nivel = (b) => b < 4 ? 0.6 : b < 12 ? 0.75 : b < 20 ? 0.85 : b < 28 ? 1 : b < 36 ? 0.8 : [0.7, 0.6, 0.48, 0.36][b - 36];
for (let b = 0; b < NB; b++) {
  const c = CH[chords[b]], L = nivel(b), last = b === NB - 1;
  // bajo en el primer tiempo: fundamental, y la quinta cuando el acorde se repite
  const rep = b > 0 && chords[b - 1] === chords[b];
  pluck(at(b, 0) + j(8), hz(c.b[rep ? 1 : 0]), last ? 4 : 1.7, 0.21 * L, BAJO);
  if (last) { c.v.forEach((m, i) => pluck(at(b, 0) + 0.05 + i * 0.07, hz(m), 4, 0.07 * L, ACORDE)); continue; }
  if (b < 4) {                                                   // entrada: el acorde desgranado, sin vals todavía
    [c.v[0], c.v[1], c.v[2], c.v[1]].forEach((m, i) => pluck(at(b, 2 + i) + j(10), hz(m), 1.6, 0.085 * L, ACORDE));
  } else {                                                       // el vals: dos acordes cortos y quedos en los tiempos 2 y 3
    for (const s of [2, 4]) c.v.forEach((m, i) => pluck(at(b, s) + i * 0.011 + j(8), hz(m), 0.62, (s === 2 ? 0.062 : 0.05) * L * (0.85 + 0.3 * rand()), ACORDE));
    if (b % 8 === 3) pluck(at(b, 5) + j(8), hz(c.b[1] + 2), 0.5, 0.13 * L, BAJO);   // un bordón de paso cada ocho compases
  }
}
frase(4, TEMA_A, 0.85);
frase(12, TEMA_A2, 0.95);
frase(20, TEMA_B, 1, 0, true);
frase(28, TEMA_A2, 0.8, -12);                                     // la última vuelta, una octava abajo: más cerca
frase(36, FINAL, 0.7);

/* ---------- Reverberación (Freeverb) ---------- */
function freeverb(input, spread) {
  const out = new Float32Array(input.length);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((l) => ({ buf: new Float32Array(l + spread), i: 0, store: 0 }));
  const alls = [556, 441, 341, 225].map((l) => ({ buf: new Float32Array(l + spread), i: 0 }));
  const fb = 0.91, damp = 0.36;
  for (let n = 0; n < input.length; n++) {
    const x = input[n] * 0.03;
    let y = 0;
    for (const c of combs) { const o = c.buf[c.i]; c.store = o * (1 - damp) + c.store * damp; c.buf[c.i] = x + c.store * fb; if (++c.i >= c.buf.length) c.i = 0; y += o; }
    for (const a of alls) { const o = a.buf[a.i]; a.buf[a.i] = y + o * 0.5; if (++a.i >= a.buf.length) a.i = 0; y = o - y; }
    out[n] = y;
  }
  return out;
}
const wetL = freeverb(send, 0), wetR = freeverb(send, 23);

/* ---------- Mezcla final ---------- */
const L = new Float32Array(N), R = new Float32Array(N);
const aLP = 1 - Math.exp(-2 * Math.PI * 7000 / SR), aHP = 1 - Math.exp(-2 * Math.PI * 38 / SR);
let lpl = 0, lpr = 0, hpl = 0, hpr = 0, peak = 0;
const fadeIn = 0.25 * SR, fadeOut = 2.8 * SR;
for (let n = 0; n < N; n++) {
  let l = dryL[n] + wetL[n] * 1.5, r = dryR[n] + wetR[n] * 1.5;
  lpl += aLP * (l - lpl); lpr += aLP * (r - lpr);
  hpl += aHP * (lpl - hpl); hpr += aHP * (lpr - hpr);
  l = lpl - hpl; r = lpr - hpr;
  let g = Math.min(1, n / fadeIn);
  if (n > N - fadeOut) g *= 0.5 - 0.5 * Math.cos(Math.PI * (N - n) / fadeOut);
  L[n] = l * g; R[n] = r * g;
  peak = Math.max(peak, Math.abs(L[n]), Math.abs(R[n]));
}
const norm = 0.7 / peak;       // pico a −3 dBFS
let sum = 0;
for (let n = 0; n < N; n++) { L[n] *= norm; R[n] *= norm; sum += L[n] * L[n] + R[n] * R[n]; }

/* ---------- WAV de 16 bits ---------- */
const bytes = new Uint8Array(44 + N * 4), dv = new DataView(bytes.buffer);
const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
str(0, 'RIFF'); dv.setUint32(4, 36 + N * 4, true); str(8, 'WAVEfmt ');
dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
dv.setUint32(24, SR, true); dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
str(36, 'data'); dv.setUint32(40, N * 4, true);
for (let n = 0; n < N; n++) {
  const dither = (rand() - rand()) / 32768;
  dv.setInt16(44 + n * 4, Math.max(-32768, Math.min(32767, Math.round((L[n] + dither) * 32767))), true);
  dv.setInt16(46 + n * 4, Math.max(-32768, Math.min(32767, Math.round((R[n] + dither) * 32767))), true);
}
Deno.writeFileSync(OUT, bytes);
console.log(JSON.stringify({ archivo: OUT, segundos: +(N / SR).toFixed(2), picoAntes: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / (2 * N))).toFixed(1), compas: +BAR.toFixed(4) }));
