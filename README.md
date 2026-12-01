# Chromatic Laboratory

[![Live App](https://img.shields.io/badge/Live-oathanrex.github.io%2Fchromatic--laboratory-10b981?style=flat-square)](https://oathanrex.github.io/chromatic-laboratory/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-6366f1?style=flat-square)](#architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

Perceptually uniform **OKLCH color system generator** with real-time **Display-P3 gamut detection**, **Tailwind v4 `@theme`** & **W3C Design Tokens (DTCG) JSON** exports, semantic `color-mix()` scales, WCAG contrast auditing, and live UI previews.

> **Unified Platform:** Now merges the best features of `oklch-tool` (50–900 scales, alpha variants, WCAG matrix, UI component preview, FAQ) with `chromatic-laboratory` (semantic tint/shade scales, hue interpolation, blend mode lab).

---

## Live Demo

**[https://oathanrex.github.io/chromatic-laboratory/](https://oathanrex.github.io/chromatic-laboratory/)**

Supports deep-linking via URL query parameters:
- `?l=0.65&c=0.16&h=165` (also backward-compatible with `l=65`)
- `?hex=0D6E52` or `?color=6366F1`

---

## Key Features

- **Display-P3 Gamut Indicator & Snap Controls**: Exact CSS Color 4 OKLab → sRGB and Display-P3 gamut boundary detection (`sRGB Safe`, `Display-P3 Wide`, `Out of P3`), live chroma meter, per-swatch `P3` badges, and one-click `Snap to sRGB` / `Snap to P3` clamping.
- **Tailwind CSS v4 `@theme` Export**: Copy-paste CSS-first `@theme` blocks with `50–900` perceptual scales, `tint-1..4` / `shade-1..4` mixes, alpha variants, and semantic aliases.
- **W3C Design Tokens JSON (DTCG)**: Standards-compliant `$schema`, `$type: "color"`, structured `oklch` `$value`, sRGB `hex` fallback, and Display-P3 `$extensions`.
- **Dual Scale Architecture**:
  - **50–900 Perceptual Scale** with keyboard navigation (`ArrowLeft` / `ArrowRight`) and full swatch inspector (`OKLCH`, `HEX`, `Display-P3`, `RGB`).
  - **Semantic Mix Scale** (`Tint 4` → `Base` → `Shade 4`) using CSS `color-mix(in oklch, ...)`.
- **WCAG 2.1 Contrast Auditing & Live UI Preview**: Instant AA / AA Large / AAA pass/fail checks against white & black plus Light/Dark UI component previews.
- **Hue Interpolation & Blend Mode Lab**: Side-by-side `in oklch shorter hue`, `in oklch longer hue`, and `in srgb` comparisons plus interactive triadic blend modes (`multiply`, `screen`, `overlay`, `color-dodge`, `difference`).

---

## Architecture

Zero runtime dependencies, zero build step required for GitHub Pages:

```text
chromatic-laboratory/
├── index.html                 # Semantic HTML5 shell
├── styles.css                 # Obsidian dark design system & responsive layout
├── js/
│   ├── color-engine.js        # Exact OKLab/OKLCH, sRGB, Display-P3 & WCAG math
│   ├── exporters.js           # Tailwind v4 @theme, W3C DTCG, CSS, Figma, Tailwind v3
│   └── app.js                 # Reactive state, URL sync, DOM rendering
└── tests/
    └── color-engine.test.mjs  # Native Node test suite
```

### Run Tests Locally

Requires Node.js 20+ (no `npm install` needed):

```bash
npm test
```

---

## Related Color Tools by Oathan Rex

- [CSS Studio Pro](https://oathanrex.github.io/css-studio-pro/) — Full CSS gradient, glassmorphism, shadow & color workstation
- [CSS Named Colors Explorer](https://oathanrex.github.io/css-named-colors-explorer/) — Interactive gallery of 147 CSS named colors
- [Pro Color Extractor](https://oathanrex.github.io/pro-color-extractor/) — Extract dominant palettes from images

---

## License

[MIT](LICENSE) © [Oathan Rex](https://oathanrex.github.io/)
