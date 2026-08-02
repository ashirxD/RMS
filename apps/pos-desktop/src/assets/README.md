# `src/assets`

Static assets imported by the renderer and processed by Vite.

```
assets/
  styles/     Global stylesheet and design tokens
  images/     Logos, illustrations, empty-state artwork
  fonts/      Self-hosted webfonts
```

## Rules

- **Everything is bundled.** No CDN references, no remote fonts, no external
  images. The Content-Security-Policy blocks them, and correctly so: the till
  must render identically with the network unplugged.
- **Prefer SVG** for icons and logos. It scales across the range of till display
  densities without extra assets, and it inlines cheaply.
- **Application icons do not live here.** Installer and window icons belong in
  `apps/pos-desktop/build/`, which `electron-builder` reads.
