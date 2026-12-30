# Echo Realms

A browser-native 3D isometric action RPG foundation. Built with React, TypeScript, Vite, and Three.js; designed for static hosting on Vercel.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run typecheck
npm run build
npm run preview
```

## Phase 1 foundation

- Full-viewport WebGL scene with orthographic isometric camera.
- Responsive renderer, resize handling, and camera controls (pan, zoom, rotate).
- Procedural placeholder terrain, stone structures, lighting, fog, and scene framing.
- React HUD shell, realm label, and responsive layout.
- Strict TypeScript and Vite production build pipeline.

## Architecture direction

All gameplay runs in the browser. Keep game state and simulation client-side; use Vercel for static hosting and optional serverless services only if later systems require them.

World architecture should support word-defined realm/zone identifiers. Future realm content should be data-driven (realm definitions, spawn tables, environment palettes, encounter sets) rather than hard-coded into the renderer.

## Current limitations

This is a foundation scene, not a playable combat prototype. Models and environment art are procedural placeholders. No character controller, enemies, combat, inventory, save system, or word-combination portal system is implemented yet.

## Next work

1. Replace primitive landmarks with the first authored environment kit.
2. Add a player character and isometric movement/controller.
3. Add a realm registry keyed by word combinations and portal interaction.
4. Add camera follow, collision, and navigation.
