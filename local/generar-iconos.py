#!/usr/bin/env python3
# Genera los íconos de la app instalada (web/icono-180.png, -192.png y -512.png):
# fondo verde Clorofila y una hoja simple en crema, sin texto.
#
#   python3 local/generar-iconos.py
#
# La hoja ocupa el centro con margen de sobra: el ícono de 512 también se
# declara "maskable" en el manifest, y Android lo recorta en círculo dejando
# visible solo el 80 % del medio. Con la hoja y su tallo adentro de ese círculo
# no se corta nada. Se dibuja al cuádruple y se achica para que el borde salga suave.
import math
import os
from PIL import Image, ImageDraw

VERDE = (0x2D, 0x4A, 0x3E)
CREMA = (0xF5, 0xF0, 0xE8)
TAMANOS = [180, 192, 512]
SOBREMUESTREO = 4


def hoja(lado):
    """Dibuja la hoja sobre un lienzo cuadrado de `lado` píxeles."""
    img = Image.new("RGB", (lado, lado), VERDE)
    d = ImageDraw.Draw(img)
    # Coordenadas en fracción del lado: punta de abajo a la izquierda, punta de
    # arriba a la derecha, y el ancho máximo de la hoja a cada costado del eje.
    ax, ay, bx, by = 0.31, 0.69, 0.69, 0.31
    ancho = 0.15
    ptos_a, ptos_b = [], []
    pasos = 60
    largo = math.hypot(bx - ax, by - ay)
    nx, ny = -(by - ay) / largo, (bx - ax) / largo  # perpendicular al eje
    for i in range(pasos + 1):
        t = i / pasos
        cx, cy = ax + (bx - ax) * t, ay + (by - ay) * t
        # Más panzuda hacia la base que hacia la punta, como una hoja de verdad.
        w = ancho * (math.sin(math.pi * t) ** 0.85) * (1.15 - 0.3 * t)
        ptos_a.append((cx + nx * w, cy + ny * w))
        ptos_b.append((cx - nx * w, cy - ny * w))
    contorno = ptos_a + ptos_b[::-1]
    d.polygon([(x * lado, y * lado) for x, y in contorno], fill=CREMA)
    grosor = max(2, round(lado * 0.022))
    # Nervadura central, en el verde del fondo, que no llega a la punta.
    d.line([(ax * lado, ay * lado), ((ax + (bx - ax) * 0.76) * lado, (ay + (by - ay) * 0.76) * lado)],
           fill=VERDE, width=grosor)
    # Tallo, que sale de la base hacia abajo a la izquierda.
    d.line([(ax * lado, ay * lado), (0.25 * lado, 0.75 * lado)], fill=CREMA, width=grosor + 1)
    return img


def main():
    destino = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
    for t in TAMANOS:
        grande = hoja(t * SOBREMUESTREO)
        chico = grande.resize((t, t), Image.LANCZOS)
        ruta = os.path.join(destino, "icono-%d.png" % t)
        chico.save(ruta, "PNG", optimize=True)
        print("  " + os.path.normpath(ruta))


if __name__ == "__main__":
    main()
