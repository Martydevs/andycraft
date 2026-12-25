# Andycraft — Romantic Edition

Un regalo de cumpleaños para Andrea: un pequeño mundo de bloques en primera persona. Ella camina
por un sendero de piedra entre flores al atardecer hasta una casita de madera. Dentro, una pared
guarda un collage de polaroids de los dos: al mirar una y hacer clic se abre en grande con su
texto. Sobre el tejado flotan las letras **"TE AMO ANDREA"**.

El juego abre en una pantalla de título sobre el propio mundo, con la cámara girando despacio
alrededor de la casa:

- **Jugar**: entra al mundo en primera persona.
- **Subir fotos**: abre en una pestaña nueva el portal externo de subida (`/upload.html`), con la
  misma estética de bloques y piedra de Andycraft. Permite subir, editar texto/fecha o eliminar
  fotos directamente sin inicio de sesión (álbum privado compartido entre dos personas); las fotos
  se guardan de forma persistente en Neon y aparecen en la pared de la casa al abrir el juego
  (después de las de `memories.json`, hasta 24 tarjetas).
- **Avatar**: elige el personaje (Andrea formal, Andrea de turno, Andrea casual, André) y míralo de
  cerca; arrastra para girarlo. En el juego, `F5` cambia entre primera persona, detrás y delante.
- **Ajustes**: elige los gráficos entre _Calidad_ (sombras suaves, brillo y antialiasado a
  resolución completa), _Equilibrado_ y _Rendimiento_ (sin sombras ni brillo, a resolución baja).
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

### Opción 1: Portal web con Neon (`/upload.html`)

1. Copia `.env.example` a `.env` (ignorado por Git) y configura los dos endpoints públicos de Neon:

    ```env
    VITE_NEON_AUTH_URL=https://<tu-endpoint>.neonauth.<region>.aws.neon.tech/<db>/auth
    VITE_NEON_DATA_API_URL=https://<tu-endpoint>.apirest.<region>.aws.neon.tech/<db>/rest/v1
    ```

    El cliente nunca usa cadenas de conexión de Postgres, contraseñas ni claves privadas.

2. Abre `/upload.html` (o pulsa **Subir fotos** en el menú principal) y arrastra o selecciona fotos
   JPG, PNG o WebP.
3. Cada imagen se valida, reorienta según EXIF, redimensiona a un máximo de 1280 px, recomprime a
   WebP (o JPEG) por debajo de 1 MiB (eliminando metadatos EXIF) y se guarda atómicamente en
   `public.photos` + `public.photo_blobs` mediante la función `public.upload_photo`.
4. Al abrir el juego (`index.html`), la pared descarga las fotos de Neon con el token anónimo y las
   combina después de `public/memories/memories.json` (máximo 24 tarjetas, mínimo 12 con tarjetas
   pastel de relleno). Si faltan las variables de entorno o no hay red, el juego arranca sin
   bloqueos con las fotos locales y/o marcadores pastel.

### Seguridad y despliegue en Neon (Desarrollo y Producción)

La migración `migrations/002_harden_client_access.sql` está aplicada tanto en `development`
(`br-crimson-dust-b51a0y9u`) como en `production` (`br-old-fire-b5icvqc6`):

- Activa Row Level Security (RLS) en `public.photos`, `public.photo_blobs` y
  `public.schema_migrations`.
- Revoca todos los privilegios de `public.schema_migrations` para `anonymous` y `authenticated`
  (sin políticas permisivas).
- Permite al rol `anonymous` (y `authenticated`) gestionar `public.photos` (con `UPDATE` limitado
  a las columnas de metadatos) y `public.photo_blobs` para el portal público privado sin inicio de
  sesión.
- Crea la RPC `SECURITY INVOKER` `public.upload_photo(...)` con bloqueo transaccional para el tope
  de 24 fotos, lista blanca de MIME (`image/jpeg`, `image/png`, `image/webp`), límite de 1 MiB y
  verificación SHA-256 en Postgres.
- Deshabilita el registro público de cuentas en Neon Auth (`disable_sign_up: true`) en ambas ramas.

Para desplegar `dist/` en producción, configura las variables de entorno `VITE_NEON_AUTH_URL` y
`VITE_NEON_DATA_API_URL` apuntando a la rama `production` (`br-old-fire-b5icvqc6`) y ejecuta
`bun run build`.

### Opción 2: Fotos locales en `public/memories/`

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
bun run dev         # servidor de desarrollo en http://localhost:5173 (y /upload.html)
bun run build       # comprueba tipos y genera dist/ (index.html + upload.html)
bun run start       # sirve la versión de producción
bun run check       # tsc + eslint
bun run fmt:fix     # prettier
```

`bun run build` genera un sitio estático multipágina en `dist/` (`index.html` y `upload.html`);
súbelo a cualquier hosting estático (Netlify, Vercel, GitHub Pages…). El portal `/upload.html` no
incluye PlayCanvas ni Ammo en su bundle.

### Ayudas para depurar

- `?stats`: imprime en consola los draw calls del mundo y del frame.
- `?shot=spawn|path|door|wall|room|sign|third`: salta el menú y coloca la cámara en una vista fija,
  sin HUD, para hacer capturas y afinar la iluminación (`third` es la vista `F5` desde atrás).
- `?shot=menu|avatar`: abre esa pantalla del menú; `&skin=1..4` elige el personaje y `&turn=grados`
  lo deja quieto en ese giro.
- `?cake`: pone el pastel de cumpleaños aunque no sea el día (por ejemplo `?shot=room&cake`).

## Estructura

```
index.html                entrada del juego 3D
upload.html               portal externo de subida de fotos (sin PlayCanvas)
vite.config.ts            configuración multipágina de Vite
migrations/
  002_harden_client_access.sql  migración RLS, permisos mínimos y RPC upload_photo
src/
  main.ts                 entrada: Ammo → app → mundo → estado del juego
  app.ts                  AppBase con los sistemas de componentes justos
  game-state.ts           menú → jugando ⇄ pausa → menú, jugando ⇄ viendo foto
  neon/                   cliente Neon SDK, optimización/validación de imagen, repositorio de fotos
  upload/                 portal web externo de subida/gestión de fotos en español
  player/                 FirstPersonController del engine a paso tranquilo, avatar de cajas,
                          skins pintadas por código, vistas F5
  world/                  atlas-paint (puro 2D), atlas de texturas, bloques, rejilla de vóxeles,
                          mallado por chunks, colisiones, terreno, casa, props, vaivén de flores
  scene/                  cielo procedural al atardecer, letrero, partículas, cámara del menú
  memories/               manifiesto, cargador Neon anónimo, polaroids, collage, interacción
  ui/                     tema compartido mc-theme.css, menú de título, HUD en DOM y estilos
  audio/                  música y efectos sintetizados con WebAudio
public/
  ammo/                   física
  memories/               memories.json y las fotos locales
  skins/                  skins.json y skins PNG extra (opcional)
  audio/music.mp3         la canción (opcional)
```
