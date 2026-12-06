// «Querido Cusco» — huayno original para la primera carta.
// Melodía, armonía y arreglo propios (pentatónica de La menor, 2/4, 84 pulsos por minuto).
// Todo se sintetiza aquí: charango, guitarra, quena y bombo. No usa grabaciones ni muestras de nadie.
//
//   deno run --allow-write=sonido sonido/huayno_cusco.js sonido/querido_cusco.wav [quena]
//
// Con «quena» como segundo argumento sale solo la quena (sirve para comprobar la afinación).

const SR = 44100;
const OUT = Deno.args[0] || 'querido_cusco.wav';
const SOLO = Deno.args[1] || '';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const rand = rng(20261206);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/* ---------- Tiempo: 52 compases de 2/4, con un ritardando al final ---------- */
const BPM = 84, BAR = 2 * 60 / BPM, NB = 52;
const barDur = new Array(NB).fill(BAR);
barDur[48] = BAR * 1.04; barDur[49] = BAR * 1.14; barDur[50] = BAR * 1.3; barDur[51] = BAR * 1.3;
const barStart = []; let acc = 0.35;
for (let b = 0; b < NB; b++) { barStart[b] = acc; acc += barDur[b]; }
const TOTAL = acc + 3.2;
const N = Math.ceil(TOTAL * SR);
const at = (b, s16) => barStart[b] + (s16 / 8) * barDur[b];      // posición en semicorcheas dentro del compás
const d16 = (b) => barDur[b] / 8;

const dryL = new Float32Array(N), dryR = new Float32Array(N), send = new Float32Array(N);

/* ---------- Cuerda pulsada: suma de armónicos que se apagan (los agudos, antes) ---------- */
const scratch = new Float32Array(SR * 5);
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
  const rel = Math.min(len, Math.floor(0.03 * SR));
  for (let i = 0; i < rel; i++) scratch[len - 1 - i] *= i / rel;
  const gl = Math.cos((o.pan + 1) * Math.PI / 4), gr = Math.sin((o.pan + 1) * Math.PI / 4);
  for (let n = 0; n < len; n++) { const y = scratch[n]; dryL[n0 + n] += y * gl; dryR[n0 + n] += y * gr; send[n0 + n] += y * o.send; }
}
const CHARANGO = { pos: 0.17, decay: 5.5, damp: 0.035, K: 14, pan: 0.32, send: 0.22 };
const GUITARRA = { pos: 0.27, decay: 2.1, damp: 0.02, K: 22, pan: -0.3, send: 0.12 };

// Charango: cada orden es doble (dos cuerdas casi al unísono)
function cuerda(t, m, vel, dur = 0.85) {
  const f = hz(m), j = (rand() - 0.5) * 0.006;
  pluck(t + j, f * 1.0012, dur, 0.056 * vel, CHARANGO);
  pluck(t + j + 0.003, f * 0.9988, dur, 0.041 * vel, CHARANGO);
}
// Rasgueo: hacia abajo recorre las cinco órdenes; hacia arriba, solo las tres agudas
function rasgueo(t, voicing, dir, vel, spread = 0.018) {
  const strings = dir > 0 ? voicing : voicing.slice(2).reverse();
  strings.forEach((m, i) => cuerda(t + (i / strings.length) * spread, m, vel * (0.85 + 0.3 * rand())));
}

/* ---------- Bombo: un golpe grave y blando ---------- */
function bombo(t0, vel) {
  const n0 = Math.floor(t0 * SR), len = Math.min(Math.floor(0.55 * SR), N - n0);
  let ph = 0, lp = 0;
  for (let n = 0; n < len; n++) {
    const tt = n / SR;
    ph += 2 * Math.PI * (50 + 46 * Math.exp(-tt / 0.035)) / SR;
    lp += 0.2 * ((rand() * 2 - 1) - lp);
    const y = vel * (0.42 * Math.sin(ph) * Math.exp(-tt / 0.15) * Math.min(1, tt / 0.002) + 0.1 * lp * Math.exp(-tt / 0.008));
    dryL[n0 + n] += y * 0.707; dryR[n0 + n] += y * 0.707; send[n0 + n] += y * 0.08;
  }
}

/* ---------- Quena: flauta con soplo, vibrato que entra tarde y apoyaturas ---------- */
function quena(notes, gain, o) {
  if (!notes.length) return;
  notes.sort((a, b) => a.t - b.t);
  const gl = Math.cos((o.pan + 1) * Math.PI / 4), gr = Math.sin((o.pan + 1) * Math.PI / 4);
  const glide = 1 - Math.exp(-1 / (0.012 * SR));
  let idx = 0, phase = 0, vph = 0, mcur = notes[0].m, lp = 0, slow = 0, drift = 0;
  const nA = Math.floor(notes[0].t * SR), last = notes[notes.length - 1];
  const nB = Math.min(N, Math.ceil((last.t + last.dur + 0.3) * SR));
  for (let n = nA; n < nB; n++) {
    const t = n / SR;
    while (idx + 1 < notes.length && t >= notes[idx + 1].t) idx++;
    const note = notes[idx], s = note.t, e = s + note.dur * 0.94, u = t - s;
    let env = 0;
    if (u >= 0 && t < e) env = Math.min(1, u / 0.045) * Math.min(1, (e - t) / 0.07) * (0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, u / note.dur)));
    let pm = (note.grace && u < 0.06) ? note.grace : note.m;
    pm -= 0.4 * Math.exp(-Math.max(0, u) / 0.03);                       // entra un poco por debajo
    const vd = note.dur > 0.32 ? smooth((u - 0.15) / 0.3) * o.vib : 0;  // el vibrato llega con la nota ya puesta
    drift += 0.0004 * ((rand() * 2 - 1) - drift);
    vph += 2 * Math.PI * (5.2 + 60 * drift) / SR;
    pm += 0.2 * vd * Math.sin(vph) + 2 * drift;
    mcur += (pm - mcur) * glide;
    phase += 2 * Math.PI * 440 * Math.pow(2, (mcur - 69) / 12) / SR;
    const x = Math.sin(phase) + 0.3 * env * Math.sin(2 * phase + 0.4) + 0.11 * env * Math.sin(3 * phase + 1.1) + 0.04 * Math.sin(4 * phase);
    lp += 0.45 * ((rand() * 2 - 1) - lp); slow += 0.08 * (lp - slow);
    const soplo = (lp - slow) * (0.1 + 0.5 * Math.exp(-Math.max(0, u) / 0.04)) * 2.2 * o.breath;
    const y = gain * note.vel * env * (x * (1 + 0.06 * vd * Math.sin(vph)) + soplo);
    dryL[n] += y * gl; dryR[n] += y * gr; send[n] += y * o.send;
  }
}

/* ---------- Armonía ---------- */
const VOICING = {            // charango (afinación Sol–Do–Mi–La–Mi)
  Am: [69, 72, 76, 69, 76], C: [67, 72, 76, 72, 79], G: [67, 74, 79, 71, 79], E7: [68, 74, 76, 71, 76],
};
const BASS = { Am: [45, 40], C: [48, 43], G: [43, 50], E7: [40, 47] };   // guitarra: fundamental y quinta
const RUN = { Am: [40, 43], C: [43, 45], G: [48, 45], E7: [45, 43] };    // bordones que llevan al acorde siguiente

const PH_A = ['Am', 'C', 'C', 'E7', 'Am', 'C', ['C', 'E7'], 'Am'];
const PH_B = ['C', 'C', 'G', 'G', 'Am', 'C', 'E7', 'Am'];
const chords = [
  'Am', 'C', 'E7', 'Am',            // 0–3   entrada
  ...PH_A, ...PH_A,                 // 4–19  tema A, dos veces
  ...PH_B, ...PH_B,                 // 20–35 tema B, dos veces
  'Am', 'C', 'C', 'E7',             // 36–39 puente (charango en trémolo)
  ...PH_A,                          // 40–47 tema A, con quenacho a la octava
  'C', 'E7', 'Am', 'Am',            // 48–51 final
].map((c) => Array.isArray(c) ? c : [c, c]);

/* ---------- Melodía (original). Cada compás: [nota MIDI o null, duración en semicorcheas] ---------- */
const A4 = 69, C5 = 72, D5 = 74, E5 = 76, G5 = 79, A5 = 81, C6 = 84;
const TEMA_A = [
  [[E5, 2], [G5, 2], [A5, 4]],
  [[G5, 3], [E5, 1], [G5, 4]],
  [[E5, 2], [D5, 2], [C5, 2], [D5, 2]],
  [[E5, 6], [null, 2]],
  [[E5, 2], [G5, 2], [A5, 2], [C6, 2]],
  [[A5, 3], [G5, 1], [E5, 4]],
  [[G5, 2], [E5, 2], [D5, 2], [C5, 2]],
  [[A4, 6], [null, 2]],
];
const TEMA_B = [
  [[C6, 4], [A5, 2], [G5, 2]],
  [[A5, 3], [G5, 1], [E5, 4]],
  [[G5, 2], [A5, 2], [G5, 2], [E5, 2]],
  [[D5, 6], [null, 2]],
  [[E5, 2], [G5, 2], [A5, 4]],
  [[G5, 2], [E5, 2], [D5, 2], [C5, 2]],
  [[D5, 2], [E5, 2], [D5, 2], [C5, 2]],
  [[A4, 6], [null, 2]],
];
const FINAL = [
  [[E5, 2], [D5, 2], [C5, 4]],
  [[D5, 2], [E5, 2], [D5, 2], [C5, 2]],
  [[A4, 12]],
];
const PENTA = [A4, C5, D5, E5, G5, A5, C6, 86];
const vecinaAlta = (m) => PENTA[Math.min(PENTA.length - 1, PENTA.indexOf(m) + 1)];

function frase(startBar, tema, vel, conApoyaturas) {
  const notes = [];
  tema.forEach((bar, i) => {
    let s = 0;
    for (const [m, len] of bar) {
      if (m !== null) {
        const b = startBar + i;
        const dur = at(b + Math.floor((s + len) / 8), (s + len) % 8) - at(b, s);
        notes.push({ t: at(b, s), dur, m, vel, grace: conApoyaturas && len >= 4 ? vecinaAlta(m) : 0 });
      }
      s += len;
    }
  });
  return notes;
}

/* ---------- Arreglo ---------- */
const nivel = (b) =>
  b < 4 ? { ch: 0.7, gt: 0.5, bo: 0 } :
  b < 12 ? { ch: 0.75, gt: 0.8, bo: 0.6 } :
  b < 20 ? { ch: 0.85, gt: 0.85, bo: 0.7 } :
  b < 36 ? { ch: 1, gt: 1, bo: 0.85 } :
  b < 40 ? { ch: 0.55, gt: 0.7, bo: 0.4 } :
  b < 48 ? { ch: 0.95, gt: 0.95, bo: 0.8 } :
  [{ ch: 0.8, gt: 0.8, bo: 0.6 }, { ch: 0.65, gt: 0.7, bo: 0.4 }, { ch: 0.5, gt: 0.6, bo: 0.25 }, { ch: 0.35, gt: 0, bo: 0 }][b - 48];

if (SOLO !== 'quena') {
  for (let b = 0; b < NB; b++) {
    const [c1, c2] = chords[b], L = nivel(b);
    const v1 = VOICING[c1], v2 = VOICING[c2];

    // Charango
    if (b < 4) {                                             // entrada: arpegio
      const orden = [...v1].sort((x, y) => x - y);
      [0, 2, 4, 2, 1, 2, 4, 2].forEach((k, s) => cuerda(at(b, s), orden[k], L.ch * (s % 4 === 0 ? 2.8 : 2.0), 1.1));
    } else if (b < 50) {                                     // el rasgueo del huayno: corchea y dos semicorcheas
      [[0, 1, 0.9, v1], [2, 1, 0.55, v1], [3, -1, 0.4, v1], [4, 1, 0.8, v2], [6, 1, 0.55, v2], [7, -1, 0.4, v2]]
        .forEach(([s, dir, vel, v]) => rasgueo(at(b, s), v, dir, vel * L.ch));
    } else if (b === 50) {                                   // final: acorde desgranado y arpegio que se apaga
      rasgueo(at(b, 0), v1, 1, 0.9 * L.ch, 0.09);
      const orden = [...v1].sort((x, y) => x - y);
      [0, 1, 2, 4].forEach((k, i) => cuerda(at(b, 4 + i), orden[k], L.ch * (1 - i * 0.12), 1.6));
    } else {
      rasgueo(at(b, 0), v1, 1, 0.8 * L.ch, 0.14);
      cuerda(at(b, 4), 81, 0.6 * L.ch, 2.5);
    }

    // Guitarra: fundamental al primer tiempo; quinta o bordón al segundo
    if (L.gt > 0 && b >= 2) {
      const next = chords[b + 1] ? chords[b + 1][0] : null;
      pluck(at(b, 0), hz(BASS[c1][0]), b === 50 ? 3.2 : 1.3, 0.2 * L.gt, GUITARRA);
      if (b < 50) {
        if (b % 4 === 3 && next && next !== c2) {
          RUN[next].forEach((m, i) => pluck(at(b, 4 + i * 2), hz(m), 0.6, 0.17 * L.gt, GUITARRA));
        } else {
          pluck(at(b, 4), hz(c1 === c2 ? BASS[c2][1] : BASS[c2][0]), 1.1, 0.16 * L.gt, GUITARRA);
        }
      }
    }

    // Bombo
    if (L.bo > 0) {
      bombo(at(b, 0), 0.8 * L.bo);
      if (b < 50) { bombo(at(b, 3), 0.22 * L.bo); bombo(at(b, 4), 0.5 * L.bo); }
    }
  }

  // Puente: el charango canta el comienzo del tema en trémolo
  frase(36, TEMA_A.slice(0, 4), 1, false).forEach((nt) => {
    const paso = d16(36) / 2, veces = Math.max(1, Math.round(nt.dur * 0.92 / paso));
    for (let i = 0; i < veces; i++) cuerda(nt.t + i * paso, nt.m, (i === 0 ? 1.7 : 1.15) * (0.85 + 0.3 * rand()), 0.5);
  });
}

// Quena
const QUENA = { pan: -0.05, send: 0.34, vib: 1, breath: 1 };
const voz = [
  ...frase(4, TEMA_A, 0.85, false), ...frase(12, TEMA_A, 0.95, true),
  ...frase(20, TEMA_B, 1, false), ...frase(28, TEMA_B, 1, true),
  ...frase(40, TEMA_A, 1, true), ...frase(48, FINAL, 0.85, false),
];
quena(voz, 0.15, QUENA);
// Última vuelta del tema: un quenacho dobla a la octava baja
if (SOLO !== 'quena') quena(frase(40, TEMA_A, 1, false).map((n) => ({ ...n, m: n.m - 12, grace: 0 })), 0.065, { pan: 0.18, send: 0.4, vib: 0.6, breath: 1.5 });

/* ---------- Reverberación (Freeverb) ---------- */
function freeverb(input, spread) {
  const out = new Float32Array(input.length);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((l) => ({ buf: new Float32Array(l + spread), i: 0, store: 0 }));
  const alls = [556, 441, 341, 225].map((l) => ({ buf: new Float32Array(l + spread), i: 0 }));
  const fb = 0.9, damp = 0.32;
  for (let n = 0; n < input.length; n++) {
    const x = input[n] * 0.03;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.store = o * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * fb;
      if (++c.i >= c.buf.length) c.i = 0;
      y += o;
    }
    for (const a of alls) {
      const o = a.buf[a.i];
      a.buf[a.i] = y + o * 0.5;
      if (++a.i >= a.buf.length) a.i = 0;
      y = o - y;
    }
    out[n] = y;
  }
  return out;
}
const wetL = freeverb(send, 0), wetR = freeverb(send, 23);

/* ---------- Mezcla final ---------- */
const L = new Float32Array(N), R = new Float32Array(N);
const aLP = 1 - Math.exp(-2 * Math.PI * 8500 / SR), aHP = 1 - Math.exp(-2 * Math.PI * 38 / SR);
let lpl = 0, lpr = 0, hpl = 0, hpr = 0, peak = 0;
const fadeIn = 0.25 * SR, fadeOut = 2.6 * SR;
for (let n = 0; n < N; n++) {
  let l = dryL[n] + wetL[n] * 1.4, r = dryR[n] + wetR[n] * 1.4;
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
console.log(JSON.stringify({
  archivo: OUT, segundos: +(N / SR).toFixed(2), picoAntes: +peak.toFixed(3),
  rmsDb: +(10 * Math.log10(sum / (2 * N))).toFixed(1),
  compas: +BAR.toFixed(4), inicioTemaA: +barStart[4].toFixed(3),
}));
