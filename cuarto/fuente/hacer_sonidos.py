"""Los sonidos del cuarto (foley), hechos por síntesis: no usan grabaciones de nadie.
Uso: python hacer_sonidos.py carpeta_wav   (necesita numpy). Luego cada WAV se pasa a MP3 con ffmpeg.
Cada sonido se arma con ruido filtrado y pequeños golpes: el papel son cientos de crujidos muy cortos,
la cámara es aire que pasa, la puerta es un pestillo y una bisagra, el ambiente es la ciudad de noche a lo lejos."""
import sys, os, wave
import numpy as np

SR = 44100
rng = np.random.default_rng(23)
T = lambda d: np.arange(int(d * SR)) / SR
ruido = lambda n: rng.standard_normal(n)

def banda(x, lo=None, hi=None, q=.22):
    """Filtro por FFT con bordes suaves (circular: si la señal es periódica, lo sigue siendo)."""
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); f[0] = 1e-3; H = np.ones_like(f)
    if lo: H *= 1 / (1 + np.exp(-4 * np.log2(f / lo) / q))
    if hi: H *= 1 / (1 + np.exp(4 * np.log2(f / hi) / q))
    return np.fft.irfft(X * H, len(x))

def curva(t, pts):
    """Envolvente por puntos [(segundo, valor), ...], suavizada."""
    e = np.interp(t, [p[0] for p in pts], [p[1] for p in pts]); k = np.hanning(int(.012 * SR) | 1); k /= k.sum()
    return np.convolve(e, k, 'same')

def granos(dur, mov, dens, largo=(.0003, .004), lo=1600, hi=12000, disp=.8):
    """Crujidos: muchos golpes de ruido muy cortos, más densos y fuertes donde «mov» es alto."""
    n = int(dur * SR); x = np.zeros(n + 600); m = mov(T(dur)); m = np.clip(m, 0, None)
    for i in rng.integers(0, n, int(dens * dur * 3)):
        if rng.random() > m[i] / (m.max() + 1e-9): continue
        L = int(rng.uniform(*largo) * SR) + 4
        x[i:i + L] += ruido(L) * np.exp(-np.arange(L) / (L / 3.5)) * rng.lognormal(0, disp) * (.4 + .6 * m[i])
    return banda(x[:n], lo, hi)

def roce_(dur, mov, lo, hi, temblor=.5):
    """Fricción continua (papel contra papel): ruido filtrado con un temblor irregular."""
    n = int(dur * SR); t = T(dur); trem = banda(ruido(n), 12, 70); trem = 1 + temblor * trem / (np.abs(trem).max() + 1e-9)
    return banda(ruido(n), lo, hi) * np.clip(mov(t), 0, None) * trem

def barrido(dur, centro, ancho=.8, lo=90, hi=5000, nb=16):
    """Aire que pasa: ruido cuya banda se desplaza siguiendo centro(t) en Hz."""
    n = int(dur * SR); t = T(dur); base = ruido(n); fc = np.geomspace(lo, hi, nb); c = np.log2(centro(t)); y = np.zeros(n)
    for f in fc: y += banda(base, f / 1.19, f * 1.19, .15) * np.exp(-.5 * ((np.log2(f) - c) / ancho) ** 2)
    return y

def golpe(dur, parciales, t0=0.0):
    """Golpe con resonancias: [(Hz, segundos de caída, peso), ...]"""
    t = T(dur); y = np.zeros(len(t)); a = np.clip(t - t0, 0, None); on = t >= t0
    for f, d, w in parciales: y += w * np.sin(2 * np.pi * f * a + rng.uniform(0, 6.28)) * np.exp(-a / d) * on
    return y

def sala(x, cola=.09, mezcla=.16, seed=1):
    """Un poco de cuarto: reverberación corta, distinta en cada oído."""
    g = np.random.default_rng(seed); n = int(.38 * SR); out = []
    for ch in range(2):
        ir = g.standard_normal(n) * np.exp(-np.arange(n) / (cola * SR)); ir[:int(.004 * SR)] = 0; ir = banda(ir, 250, 6500)
        ir /= np.sqrt((ir ** 2).sum()); N = len(x) + n
        wet = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)
        out.append(np.pad(x, (0, n)) * (1 - mezcla * .5) + wet * mezcla)
    return np.stack(out, 1)

def fin(y, pico=.5, entra=.004, sale=.05):
    if y.ndim == 1: y = np.stack([y, y], 1)
    n = len(y); a = int(entra * SR); b = int(sale * SR); e = np.ones(n); e[:a] = np.linspace(0, 1, a); e[-b:] = np.linspace(1, 0, b)
    y = y * e[:, None]; return y / (np.abs(y).max() + 1e-9) * pico

def norm(x): return x / (np.abs(x).max() + 1e-9)

S = {}

# --- toque: la yema o la punta del lapicero sobre la madera (botones) ---
t = T(.14)
S['toque'] = fin(sala(golpe(.14, [(310, .016, 1), (640, .010, .5), (1180, .006, .25)]) + .35 * norm(granos(.14, lambda t: np.exp(-t / .004), 5000, lo=1800, hi=7000)), .05, .12, 2), .32, .001, .04)

# --- roce: la mano pasa sobre el sobre ---
S['roce'] = fin(sala(norm(roce_(.32, lambda t: np.sin(np.pi * np.clip(t / .32, 0, 1)) ** 2, 2200, 9000, .35)) + .5 * norm(granos(.32, lambda t: np.sin(np.pi * np.clip(t / .32, 0, 1)) ** 2, 500, lo=2500)), .06, .1, 3), .22, .02, .08)

# --- solapa: se levanta (o se baja) la solapa del sobre ---
mov = lambda t: curva(t, [(0, 0), (.08, .7), (.25, .45), (.5, 1), (.72, .5), (.95, .12), (1.05, 0)])
S['solapa'] = fin(sala(norm(granos(1.05, mov, 700)) + .45 * norm(roce_(1.05, mov, 900, 6000)) + .16 * norm(granos(1.05, mov, 60, (.012, .035), 220, 900, .5)), .08, .14, 4), .42)

# --- desliza: la hoja sale del sobre (papel contra papel) ---
mov = lambda t: curva(t, [(0, 0), (.15, .55), (.6, 1), (1.0, .7), (1.2, .2), (1.35, 0)])
S['desliza'] = fin(sala(norm(roce_(1.35, mov, 1300, 7500, .6)) + .3 * norm(roce_(1.35, mov, 3500, 11000, .4)) * np.linspace(.3, 1, int(1.35 * SR)) + .28 * norm(granos(1.35, mov, 260)), .08, .14, 5), .38, .03, .12)

# --- despliega: la hoja se abre (dos dobleces) ---
mov = lambda t: curva(t, [(0, 0), (.06, .9), (.2, .35), (.42, .25), (.55, 1), (.75, .5), (1.0, .15), (1.15, 0)])
S['despliega'] = fin(sala(norm(granos(1.15, mov, 1100, (.0003, .006))) + .4 * norm(roce_(1.15, mov, 800, 5000)) + .2 * norm(granos(1.15, mov, 80, (.015, .04), 180, 800, .5)), .08, .15, 6), .46)

# --- pliega: la hoja se dobla para volver al sobre ---
mov = lambda t: curva(t, [(0, 0), (.1, .6), (.3, 1), (.5, .45), (.68, .8), (.85, .2), (.95, 0)])
S['pliega'] = fin(sala(norm(granos(.95, mov, 950, (.0003, .005))) + .4 * norm(roce_(.95, mov, 800, 5000)) + .2 * norm(granos(.95, mov, 70, (.015, .04), 180, 800, .5)), .08, .15, 7), .42)

# --- posa: el sobre vuelve a quedar sobre la madera ---
S['posa'] = fin(sala(golpe(.3, [(120, .05, 1), (210, .03, .6), (430, .014, .25)]) + .5 * norm(granos(.3, lambda t: np.exp(-t / .03), 900, lo=1200, hi=8000)), .07, .14, 8), .36, .002, .1)

# --- pagina: se pasa a la carta escrita ---
mov = lambda t: curva(t, [(0, 0), (.08, .8), (.3, 1), (.45, .4), (.6, .7), (.8, .15), (.9, 0)])
S['pagina'] = fin(sala(norm(granos(.9, mov, 900)) + .7 * norm(barrido(.9, lambda t: 700 + 2600 * np.sin(np.pi * np.clip(t / .7, 0, 1)) ** 2, .7, 300, 8000) * mov(T(.9))) + .15 * norm(granos(.9, mov, 60, (.015, .04), 200, 800, .5)), .09, .16, 9), .4, .01, .12)

# --- camara: la cámara se mueve (aire y tela, grave y suave) ---
d = 1.6; env = np.sin(np.pi * np.clip(T(d) / d, 0, 1)) ** 1.6
y = barrido(d, lambda t: 220 + 480 * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2, .9, 80, 2600) * env
y = norm(y) + .12 * norm(roce_(d, lambda t: np.sin(np.pi * np.clip(t / d, 0, 1)) ** 3, 500, 2600, .5))
st = sala(y, .11, .2, 10); pan = np.linspace(-.25, .25, len(st)); st[:, 0] *= 1 - pan.clip(0, 1); st[:, 1] *= 1 + pan.clip(-1, 0)
S['camara'] = fin(st, .34, .08, .3)

# --- entra: la cámara entra en la carta (el aire se acelera, el papel roza, y un fondo grave al cruzar) ---
d = 1.9; t = T(d); env = curva(t, [(0, 0), (.5, .35), (1.05, 1), (1.3, .5), (1.9, 0)])
y = norm(barrido(d, lambda t: 260 * 2 ** (3.1 * np.clip(t / 1.1, 0, 1) ** 1.6) * (1 - .45 * np.clip((t - 1.1) / .8, 0, 1)), .75, 90, 7000) * env)
y += .32 * norm(granos(d, lambda t: curva(t, [(0, 0), (.7, .1), (1.05, 1), (1.35, .3), (1.6, 0), (1.9, 0)]), 600))
y += .26 * np.sin(2 * np.pi * (58 * t - 6 * np.clip(t - 1.0, 0, None) ** 2)) * curva(t, [(0, 0), (.9, 0), (1.08, 1), (1.5, .35), (1.9, 0)])
S['entra'] = fin(sala(y, .14, .24, 11), .42, .1, .3)

# --- puerta: el pestillo cede, la bisagra se queja un poco y entra el aire del cuarto ---
d = 2.3; t = T(d)
pest = golpe(d, [(1850, .022, 1), (2900, .014, .7), (4300, .009, .4), (150, .05, .9)], .12) + .5 * golpe(d, [(2300, .012, 1), (3600, .008, .5)], .02)
clic = np.zeros(len(t)); i = int(.12 * SR); clic[i:i + 300] = ruido(300) * np.exp(-np.arange(300) / 60); pest += .6 * banda(clic, 1500, 7000)
tren = np.zeros(len(t)); tt = .38                                                       # la bisagra: pulsos de fricción (se pega y se suelta)
while tt < 1.35:
    u = (tt - .38) / .97; ritmo = 22 + 30 * np.sin(np.pi * u) ** 1.5; tren[int(tt * SR)] = (.5 + .5 * np.sin(np.pi * u)) * rng.uniform(.6, 1); tt += rng.normal(1, .09) / ritmo
h = golpe(.12, [(330, .012, 1), (560, .010, .8), (910, .008, .5), (1480, .006, .3)])
bis = np.convolve(tren, h)[:len(t)]
aire = barrido(d, lambda t: 140 + 260 * np.clip((t - .3) / 1.6, 0, 1), 1.0, 70, 1500) * curva(t, [(0, 0), (.3, 0), (1.0, 1), (1.6, .6), (2.3, 0)])
S['puerta'] = fin(sala(norm(pest) + .55 * norm(bis) + .2 * norm(aire), .16, .26, 12), .5, .002, .3)

# --- ambiente: la ciudad de noche detrás de la ventana (una vuelta de 20 s que empalma sin corte) ---
P = 20.0; n = int(P * SR); t = np.arange(n) / SR; lfo = lambda a, k, ph: 1 + a * np.sin(2 * np.pi * k * t / P + ph)
amb = []
for ch in range(2):
    g = np.random.default_rng(100 + ch); z = lambda: g.standard_normal(n)
    y = norm(banda(z(), 45, 210)) * lfo(.22, 3, ch) * lfo(.12, 7, 1 + ch) + .13 * norm(banda(z(), 280, 1100)) * lfo(.3, 2, 2 + ch) + .018 * norm(banda(z(), 1800, 6000))
    amb.append(y)
paso = np.random.default_rng(7).standard_normal(n)                                      # dos carros que pasan lejos
for t0, sg, lv, dr in [(8.5, 1.9, .30, 1), (16.0, 1.5, .18, -1)]:
    e = np.exp(-.5 * (((t - t0 + P / 2) % P - P / 2) / sg) ** 2); c = norm(banda(paso, 130, 620)) * e * lv; pn = np.clip(dr * (t - t0) / (3 * sg), -1, 1) * .5
    amb[0] += c * (1 - pn) * .5 * 2; amb[1] += c * (1 + pn) * .5 * 2
A = np.stack(amb, 1); A = A / np.abs(A).max() * .16
k = int(.3 * SR); A = np.concatenate([A[-k:], A, A[:k]])                                # 0,3 s de la misma vuelta a cada lado: el bucle va de 0,2 a 20,2 s
S['ambiente'] = A

os.makedirs(sys.argv[1], exist_ok=True)
for name, y in S.items():
    with wave.open(os.path.join(sys.argv[1], name + '.wav'), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    m = y.mean(1); X = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
    print(f"{name:10s} {len(y)/SR:5.2f} s  pico {20*np.log10(np.abs(y).max()):6.1f} dB  RMS {20*np.log10(np.sqrt((y**2).mean())+1e-9):6.1f} dB  centro {(X*f).sum()/X.sum():6.0f} Hz")
