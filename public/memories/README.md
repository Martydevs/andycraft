# Fotos

Coloca aquí las fotos (`01.jpg`, `02.jpg`, …) y descríbelas en `memories.json`:

```json
[{ "file": "01.jpg", "caption": "Nuestra primera foto juntos", "date": "2023-02-14" }]
```

- `file`: nombre del archivo dentro de esta carpeta (jpg, png o webp).
- `caption`: texto escrito a mano bajo la foto.
- `date`: fecha `AAAA-MM-DD` (opcional); se muestra en español al abrir la foto.

Entre 10 y 20 fotos caben bien en la pared. Las fotos se reducen a 512 px de ancho al cargarse,
así que no hace falta redimensionarlas antes.
