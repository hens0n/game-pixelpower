# Pixel Power

Pixel Power is a browser puzzle game built with Phaser 3 and Vite. Players launch colored pigs onto a conveyor loop, where each pig auto-fires at matching cubes to clear a pixel-art board. The project includes a menu-driven campaign, progression persistence, optimized sprite art, lightweight analytics, and an installable PWA shell.

## Current Features

- Phaser 3 game runtime with Vite-based local development, vendor chunk splitting (`phaser`), and production builds
- Responsive portrait-first layout for desktop and mobile browsers
- Level browser with paged campaign menu and board preview
- 100-level campaign (10 handcrafted, 40 generated/milestone, and 50 pixel-art boards) with progress saved in `localStorage`
- Core gameplay loop with bench management, return queue, undo, restart, and win states
- Built-in content generation and preview tooling for candidate level curation
- Optimized directional pig art, cube top textures, UI assets, lightweight procedural audio, and offline-capable service worker

## Controls

- **Mouse / touch**: select pigs, launch from bench or queue, tap on-screen touch buttons during play, and swipe/tap to browse levels in the menu
- **Keyboard (Gameplay)**:
  - `Space`: launch the front pig
  - `U` or `Enter`: undo last move
  - `R`: restart the current level
  - `M`: return to the level menu
  - `F`: toggle fullscreen
  - `N`: skip to the next level *(dev/testing shortcut)*
- **Keyboard (Level Menu)**:
  - Arrow keys (`Left` / `Right` / `Up` / `Down`): move level selection
  - `PageUp` / `PageDown`: change browser page
  - `Space` or `Enter`: launch selected level
  - `F`: toggle fullscreen

## Getting Started

### Requirements

- Node.js 18+
- npm

### Install

```bash
npm install
```

### Run Locally

```bash
npm run dev
```

Vite serves the game on `http://localhost:5173` by default.

### Production Build

```bash
npm run build
```

### Run Tests

```bash
npm test
```

### Generate Candidate Levels

```bash
npm run generate
```

### Preview Candidate Levels

```bash
npm run preview-levels
```

Then open `http://localhost:3000/tools/preview/` to review `output/candidates.json` and export accepted levels.

### Preview Production Build

```bash
npm run preview
```

## Project Structure

```text
src/
  analytics.js   Lightweight gameplay analytics hook
  data/          Level definitions, pixel-art boards, and validation
  game/          Core game logic helpers (daily mode, scoring)
  scenes/        Boot, menu, and gameplay scenes
  state/         Shared runtime and persistence state
public/
  assets/        Optimized game art and UI textures
  icons/         SVG and PNG PWA app icons
  manifest.webmanifest
  sw.js          Service worker (network-first HTML, cache-first assets)
tools/           Level generator and candidate preview tools
docs/            Design specs and documentation
output/          Local generated artifacts and browser test captures
```

## Persistence

Campaign progress is stored in browser `localStorage` under the key `pixelpower-progress-v2` (with automatic migration from `pixelpower-progress-v1` if present).

## Notes

- Phaser is split into its own vendor chunk during production builds to improve browser caching across app updates.
- The service worker (`pixel-power-v2`) precaches the core shell and icons, uses network-first for HTML navigations, and caches same-origin game assets and bundles at runtime.
- Generated artifacts and local test output are ignored by git through `.gitignore`.
