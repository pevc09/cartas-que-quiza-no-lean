# Cartas que quizá no lean — parte II

Web inmersiva en construcción. La historia se cuenta en cartas: la página no se navega, se abre.
El scroll mueve la cámara sobre video realista convertido en secuencia de fotogramas.

## Estado del avance

| Parte | Estado |
|---|---|
| El sobre (umbral) y el prólogo | Hecho: se mantiene presionado el sello para abrir |
| Carta I — Querido Cusco | Hecha: cinco escenas con scroll y música original |
| Carta II — Querida Lima | Tres clips generados, todavía sin montar |
| Carta III — La vuelta | Pendiente |
| Los videos de cada carta | Falta colocarlos (hay un recuadro reservado al final de la carta I) |

## Cómo verla en tu computadora

Hace falta servirla desde un servidor local (no abrir el archivo directamente):

```
python -m http.server 4173 --directory umbral
```

y luego abrir `http://localhost:4173`.

## Qué hay en cada carpeta

- `umbral/` — la web: `index.html` (el sobre y el prólogo) y `cusco.html` (la primera carta).
- `umbral/media/` — fotogramas WebP de cada escena, los clips de origen y la música.
- `sonido/huayno_cusco.js` — partitura y sintetizador de la música (se ejecuta con Deno).
- `propuesta-visual/prompts.md` — biblia visual y prompts de los fotogramas clave.

## De dónde sale cada cosa

- Imágenes y clips: generados en Adobe Firefly (Gemini para las imágenes, Veo 3.1 Lite para el video).
- Música: huayno original sintetizado por código; no usa grabaciones ni muestras de terceros.
- Texto: guion «Cartas que quizá no lean», versión 5.
