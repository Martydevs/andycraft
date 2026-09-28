# Andycraft — Romantic Edition

Un regalo de cumpleaños para Andrea: un pequeño mundo de bloques en primera persona. Ella camina
por un sendero de piedra entre flores al atardecer hasta una casita de madera. Dentro, una pared
guarda un collage de polaroids de los dos: al mirar una y hacer clic se abre en grande con su
texto. Sobre el tejado flotan las letras **"TE AMO ANDREA"**.

El juego abre en una pantalla de título sobre el propio mundo, con la cámara girando despacio
alrededor de la casa:

- **Jugar**: entra al mundo en primera persona.
- **Subir fotos**: añade fotos desde el equipo (o arrastrándolas) con su texto; aparecen en la
  pared después de las de `memories.json`. Por ahora sólo duran la sesión: al recargar se pierden.
- **Avatar**: elige el personaje (Andrea formal, Andrea de turno, Andrea casual, André) y míralo de
  cerca; arrastra para girarlo. En el juego, `F5` cambia entre primera persona, detrás y delante.
- **Ajustes**: elige los gráficos entre *Calidad* (sombras suaves, brillo y antialiasado a
  resolución completa), *Equilibrado* y *Rendimiento* (sin sombras ni brillo, a resolución baja).
  Se aplica al momento y el navegador lo recuerda.
- **Salir**: se despide con un fundido (el navegador no deja cerrar la pestaña por código salvo que
  la haya abierto un script).

Las frases amarillas que laten junto al título están en `src/ui/splashes.ts`; ahí también va la
fecha del cumpleaños (`BIRTHDAY`) para que ese día salga una especial y aparezca, con destellos, un
pastel de nata con una rebanada ya cortada sobre el escritorio del centro de la casa.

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
   pulsar **Jugar**; la tecla **M** la apaga y enciende. Sin el archivo, el juego va en silencio.

## Añadir skins

Los cuatro personajes se pintan por código (`src/player/skins.ts`; los colores están arriba del
archivo). Para sumar más, copia PNG de 64 × 64 con el formato estándar de skin a `public/skins/` y
lístalos en `public/skins/skins.json`:

```json
[{ "file": "mi-skin.png", "name": "Mi skin", "slim": true }]
```

`slim` indica brazos de 3 píxeles.

## Controles

| Tecla            | Acción                             |
| ---------------- | ---------------------------------- |
| `W` `A` `S` `D`  | Caminar                            |
| Ratón            | Mirar                              |
| `Espacio`        | Saltar                             |
| Clic en una foto | Abrirla en grande                  |
| `F5`             | Primera persona / detrás / delante |
| `←` `→`          | Foto anterior / siguiente          |
| `Esc`            | Cerrar la foto, o pausar el juego  |
| `M`              | Música                             |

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
- `?shot=spawn|path|door|wall|room|sign|third`: salta el menú y coloca la cámara en una vista fija,
  sin HUD, para hacer capturas y afinar la iluminación (`third` es la vista `F5` desde atrás).
- `?shot=menu|photos|avatar`: abre esa pantalla del menú; `&skin=1..4` elige el personaje y
  `&turn=grados` lo deja quieto en ese giro.
- `?cake`: pone el pastel de cumpleaños aunque no sea el día (por ejemplo `?shot=room&cake`).

## Estructura

```
src/
  main.ts                 entrada: Ammo → app → mundo → estado del juego
  app.ts                  AppBase con los sistemas de componentes justos
  game-state.ts           menú → jugando ⇄ pausa → menú, jugando ⇄ viendo foto
  player/                 FirstPersonController del engine a paso tranquilo, avatar de cajas,
                          skins pintadas por código, vistas F5
  world/                  atlas de texturas, bloques, rejilla de vóxeles, mallado por chunks,
                          colisiones, terreno, casa, props, vaivén de flores
  scene/                  cielo procedural al atardecer, letrero, partículas, cámara del menú
  memories/               manifiesto, fotos subidas, polaroids, collage, interacción
  ui/                     menú de título, HUD en DOM (pausa, visor de fotos) y estilos
  audio/                  música y efectos sintetizados con WebAudio
public/
  ammo/                   física
  memories/               memories.json y las fotos
  skins/                  skins.json y skins PNG extra (opcional)
  audio/music.mp3         la canción (opcional)
```
