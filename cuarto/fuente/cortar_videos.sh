#!/bin/sh
# Los dos videos de las cartas, cortados del cortometraje completo y comprimidos para la web
# (uso: sh cortar_videos.sh "Cartas que quizas no lean.mp4" carpeta_salida). Cada uno queda por debajo de 100 MB.
corte() { # nombre inicio duracion
  ffmpeg -v error -y -ss "$2" -t "$3" -i "$V" \
    -vf "scale=1280:720:flags=lanczos,fade=t=in:st=0:d=0.6,fade=t=out:st=$(awk -v d="$3" 'BEGIN{print d-0.6}'):d=0.6" \
    -af "afade=t=in:st=0:d=0.6,afade=t=out:st=$(awk -v d="$3" 'BEGIN{print d-0.8}'):d=0.8" \
    -c:v libx264 -preset slow -crf 24 -maxrate 1400k -bufsize 2800k -pix_fmt yuv420p -profile:v high -g 48 \
    -c:a aac -b:a 128k -ar 44100 -movflags +faststart "$O/$1.mp4"
  ffmpeg -v error -y -ss "$4" -i "$O/$1.mp4" -frames:v 1 -vf scale=960:-2 -q:v 4 "$O/$1.jpg"
}
V="$1"; O="$2"
corte cusco 100.5 300.1 14 &
corte lima  400.8 485.6 9 &
wait
