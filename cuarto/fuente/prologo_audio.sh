#!/bin/sh
# Prólogo para la web a partir de la mezcla original (uso: sh prologo_audio.sh Prologo_mezcla.wav salida.mp3)
# Quita la cortinilla de logos (la voz empieza en 22,6 s), realza un poco la voz, comprime suave y deja -16 LUFS / pico -1,5 dB.
# Si cambia el recorte inicial (19.6), hay que mover igual los "cues" de CONFIG.prologo en index.html.
CH="atrim=start=19.6:end=104.2,asetpts=PTS-STARTPTS,highpass=f=70,equalizer=f=220:t=q:w=1:g=-1.5,equalizer=f=3200:t=q:w=1.2:g=2.5,acompressor=threshold=-30dB:ratio=3:attack=12:release=220:knee=6:makeup=1"
ffmpeg -v error -y -i "$1" -af "$CH,volume=18.5dB,alimiter=limit=0.84:attack=5:release=80:level=false,afade=t=in:st=0:d=1.6,afade=t=out:st=81.6:d=3" -ar 44100 -c:a libmp3lame -b:a 160k "$2"
