# Romantic Craft

Un regalo de cumpleaños para Andrea: un pequeño mundo estilo Minecraft en primera persona. Ella
camina por un sendero de piedra entre flores al atardecer hasta una casita de madera. Dentro, una
pared guarda un collage de polaroids de los dos: al mirar una y hacer clic se abre en grande con su
texto. Sobre el tejado flotan las letras **"TE AMO ANDREA"**.

Hecho con [PlayCanvas Engine](https://developer.playcanvas.com/user-manual/engine/), TypeScript y
Vite. El mundo entero (terreno, texturas, letras, partículas y efectos de sonido) se genera por
código; sólo hacen falta las fotos y, si quieres, una canción.

## Añadir las fotos

1. Copia las fotos en `public/memories/` (jpg, png o webp; no hace falta redimensionarlas, se
   reducen a 512 px al cargarse).
2. Descríbelas en `public/memories/memories.json`:

    ```json
    [
        { "file": "01.jpg", "caption": "Nuestra primera foto juntos", "date": "2023-02-14" },
        { "file": "02.jpg", "caption": "Esa tarde en el parque", "date": "2023-04-02" }
    ]
    ```

    - `file`: nombre del archivo dentro de `public/memories/`.
    - `caption`: el texto escrito a mano bajo la polaroid.
    - `date`: `AAAA-MM-DD`, opcional; se muestra en español al abrir la foto.

    Entre 10 y 20 fotos caben bien en la pared. Si el archivo falta o la lista está vacía aparecen
    tarjetas pastel de relleno, así que el juego siempre funciona.

3. (Opcional) Guarda la canción como `public/audio/music.mp3`. Suena en bucle con un fundido al
   pulsar **Comenzar**; la tecla **M** la apaga y enciende. Sin el archivo, el juego va en silencio.

## Controles

| Tecla            | Acción                            |
| ---------------- | --------------------------------- |
| `W` `A` `S` `D`  | Caminar                           |
| Ratón            | Mirar                             |
| `Espacio`        | Saltar                            |
| Clic en una foto | Abrirla en grande                 |
| `←` `→`          | Foto anterior / siguiente         |
| `Esc`            | Cerrar la foto, o pausar el juego |
| `M`              | Música                            |

## Desarrollo

Requiere Node.js 22.23.2 o superior. El gestor de paquetes es Bun (`bun.lock`); los equivalentes
con `npm run` también funcionan.

```bash
bun install
bun run dev         # servidor de desarrollo en http://localhost:5173
bun run build       # comprueba tipos y genera dist/
bun run start       # sirve la versión de producción
bun run check       # tsc + eslint
bun run fmt:fix     # prettier
```

`bun run build` genera un sitio estático en `dist/`; súbelo a cualquier hosting (Netlify, Vercel,
GitHub Pages…). La física (Ammo), las fotos y la música se sirven desde la raíz del sitio.

### Ayudas para depurar

- `?stats`: imprime en consola los draw calls del mundo y del frame.
- `?shot=spawn|path|door|wall|room|sign`: salta la intro y coloca la cámara en una vista fija, sin
  HUD, para hacer capturas y afinar la iluminación.

## Estructura

```
src/
  main.ts                 entrada: Ammo → app → mundo → estado del juego
  app.ts                  AppBase con los sistemas de componentes justos
  game-state.ts           intro → jugando ⇄ pausa, jugando ⇄ viendo foto
  player/controller.ts    FirstPersonController del engine, a paso tranquilo
  world/                  atlas de texturas, bloques, rejilla de vóxeles, mallado por chunks,
                          colisiones, terreno, casa, props, vaivén de flores
  scene/                  cielo procedural al atardecer, letrero, partículas
  memories/               manifiesto, polaroids, collage, interacción
  ui/                     HUD en DOM (intro, pausa, visor de fotos) y estilos
  audio/                  música y efectos sintetizados con WebAudio
public/
  ammo/                   física
  memories/               memories.json y las fotos
  audio/music.mp3         la canción (opcional)
```
