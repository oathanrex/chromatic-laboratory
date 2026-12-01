/**
 * Chromatic Laboratory — Color Engine
 * Zero-dependency perceptual OKLCH, sRGB, Display-P3 gamut, and WCAG math.
 * @author Oathan Rex (https://oathanrex.github.io)
 * @license MIT
 */

export const SCALE_STEPS = Object.freeze([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]);

export const SCALE_MAP = Object.freeze({
  50: { l: 0.97, cFactor: 0.12 },
  100: { l: 0.94, cFactor: 0.24 },
  200: { l: 0.88, cFactor: 0.44 },
  300: { l: 0.8, cFactor: 0.68 },
  400: { l: 0.7, cFactor: 0.88 },
  500: { l: null, cFactor: 1 },
  600: { l: 0.55, cFactor: 0.95 },
  700: { l: 0.45, cFactor: 0.85 },
  800: { l: 0.35, cFactor: 0.7 },
  900: { l: 0.25, cFactor: 0.5 },
});

export const SEMANTIC_SCALE_CONFIG = Object.freeze([
  { id: 'tint-4', label: 'Tint 4', mixPercent: 40, target: 'white' },
  { id: 'tint-3', label: 'Tint 3', mixPercent: 30, target: 'white' },
  { id: 'tint-2', label: 'Tint 2', mixPercent: 20, target: 'white' },
  { id: 'tint-1', label: 'Tint 1', mixPercent: 10, target: 'white' },
  { id: 'base', label: 'Base', mixPercent: 0, target: null },
  { id: 'shade-1', label: 'Shade 1', mixPercent: 10, target: 'black' },
  { id: 'shade-2', label: 'Shade 2', mixPercent: 20, target: 'black' },
  { id: 'shade-3', label: 'Shade 3', mixPercent: 30, target: 'black' },
  { id: 'shade-4', label: 'Shade 4', mixPercent: 40, target: 'black' },
]);

export const ALPHAS = Object.freeze([100, 75, 50, 25]);
export const WCAG_THRESHOLDS = Object.freeze({ AA: 4.5, AA_LARGE: 3, AAA: 7 });
export const DEFAULT_COLOR = Object.freeze({ l: 0.65, c: 0.16, h: 165 });
export const MAX_CHROMA = 0.4;

const GAMUT_EPS = 0.0001;
const GAMUT_ITERATIONS = 32;
const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function clamp(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min;
}

export function round(value, decimals = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

export function normalizeHue(hue) {
  const n = Number(hue);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

export function normalizeColor(color) {
  const rawL = color?.l != null ? Number(color.l) : DEFAULT_COLOR.l;
  // Support legacy 0-100 lightness URL params gracefully
  const l = rawL > 1 ? clamp(rawL / 100, 0, 1) : clamp(rawL, 0, 1);
  const c = clamp(color?.c != null ? Number(color.c) : DEFAULT_COLOR.c, 0, MAX_CHROMA);
  const h = normalizeHue(color?.h != null ? Number(color.h) : DEFAULT_COLOR.h);
  return { l: round(l, 4), c: round(c, 4), h: round(h, 2) };
}

export function formatOklch(l, c, h, alpha = 1) {
  const ls = round(clamp(l, 0, 1), 3);
  const cs = round(clamp(c, 0, MAX_CHROMA), 3);
  const hs = round(normalizeHue(h), 1);
  if (alpha < 1) {
    return `oklch(${ls} ${cs} ${hs} / ${round(clamp(alpha, 0, 1) * 100, 0)}%)`;
  }
  return `oklch(${ls} ${cs} ${hs})`;
}

export function oklchToOklab(l, c, h) {
  const L = clamp(l, 0, 1);
  const C = Math.max(0, Number(c) || 0);
  const rad = (normalizeHue(h) * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

export function oklabToLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

/**
 * Exact CSS Color 4 Linear sRGB (D65) -> Linear Display-P3 (D65) conversion.
 */
export function linearSrgbToLinearP3(r, g, b) {
  return {
    r: 0.8224621 * r + 0.177538 * g,
    g: 0.0331941 * r + 0.9668058 * g,
    b: 0.0170827 * r + 0.0723974 * g + 0.9105199 * b,
  };
}

export function oklabToLinearP3(L, a, b) {
  const srgb = oklabToLinearSrgb(L, a, b);
  return linearSrgbToLinearP3(srgb.r, srgb.g, srgb.b);
}

export function linearToSrgbChannel(x) {
  if (x <= 0.0031308) return 12.92 * x;
  return 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

export function srgbChannelToLinear(x) {
  if (x <= 0.04045) return x / 12.92;
  return Math.pow((x + 0.055) / 1.055, 2.4);
}

export function isWithinUnitInterval(rgb) {
  return (
    rgb.r >= -GAMUT_EPS &&
    rgb.r <= 1 + GAMUT_EPS &&
    rgb.g >= -GAMUT_EPS &&
    rgb.g <= 1 + GAMUT_EPS &&
    rgb.b >= -GAMUT_EPS &&
    rgb.b <= 1 + GAMUT_EPS
  );
}

export function inSrgbGamut(l, c, h) {
  const lab = oklchToOklab(l, c, h);
  return isWithinUnitInterval(oklabToLinearSrgb(lab.L, lab.a, lab.b));
}

export function inP3Gamut(l, c, h) {
  const lab = oklchToOklab(l, c, h);
  return isWithinUnitInterval(oklabToLinearP3(lab.L, lab.a, lab.b));
}

/**
 * Returns 'srgb', 'p3', or 'out' for the given OKLCH coordinates.
 */
export function getGamutStatus(l, c, h) {
  if (inSrgbGamut(l, c, h)) return 'srgb';
  if (inP3Gamut(l, c, h)) return 'p3';
  return 'out';
}

function findMaxValidChroma(l, upperBound, h, gamut) {
  const check = gamut === 'p3' ? inP3Gamut : inSrgbGamut;
  let lo = 0;
  let hi = upperBound;
  for (let i = 0; i < GAMUT_ITERATIONS && hi - lo > GAMUT_EPS; i++) {
    const mid = (lo + hi) / 2;
    if (check(l, mid, h)) lo = mid;
    else hi = mid;
  }
  const floored = Math.floor(lo * 10000) / 10000;
  return check(l, floored, h) ? floored : Math.max(0, round(floored - 0.0001, 4));
}

/**
 * Finds the maximum chroma at a given Lightness and Hue inside 'srgb' or 'p3'.
 */
export function maxChromaInGamut(l, h, gamut = 'srgb') {
  const L = clamp(l, 0, 1);
  if (L <= 0 || L >= 1) return 0;
  return findMaxValidChroma(L, MAX_CHROMA, normalizeHue(h), gamut);
}

/**
 * Binary-search chroma reduction to fit inside 'srgb' or 'p3'.
 */
export function gamutMap(l, c, h, gamut = 'srgb') {
  const L = clamp(l, 0, 1);
  const H = normalizeHue(h);
  const C = Number.isFinite(Number(c)) ? Math.max(0, Number(c)) : 0;
  if (C <= 0 || L <= 0 || L >= 1) return { l: L, c: 0, h: H };

  const check = gamut === 'p3' ? inP3Gamut : inSrgbGamut;
  if (check(L, C, H)) return { l: L, c: C, h: H };

  return { l: L, c: findMaxValidChroma(L, C, H, gamut), h: H };
}

export function oklchToRgb(l, c, h) {
  const L = clamp(l, 0, 1);
  if (L <= 0) return { r: 0, g: 0, b: 0 };
  if (L >= 1) return { r: 255, g: 255, b: 255 };
  const mapped = gamutMap(L, c, h, 'srgb');
  const lab = oklchToOklab(mapped.l, mapped.c, mapped.h);
  const lin = oklabToLinearSrgb(lab.L, lab.a, lab.b);
  return {
    r: Math.round(clamp(linearToSrgbChannel(lin.r), 0, 1) * 255),
    g: Math.round(clamp(linearToSrgbChannel(lin.g), 0, 1) * 255),
    b: Math.round(clamp(linearToSrgbChannel(lin.b), 0, 1) * 255),
  };
}

export function oklchToP3Css(l, c, h) {
  const L = clamp(l, 0, 1);
  if (L <= 0) return 'color(display-p3 0 0 0)';
  if (L >= 1) return 'color(display-p3 1 1 1)';
  const mapped = gamutMap(L, c, h, 'p3');
  const lab = oklchToOklab(mapped.l, mapped.c, mapped.h);
  const lin = oklabToLinearP3(lab.L, lab.a, lab.b);
  // Display-P3 uses the sRGB transfer function
  const r = round(clamp(linearToSrgbChannel(lin.r), 0, 1), 4);
  const g = round(clamp(linearToSrgbChannel(lin.g), 0, 1), 4);
  const b = round(clamp(linearToSrgbChannel(lin.b), 0, 1), 4);
  return `color(display-p3 ${r} ${g} ${b})`;
}

export function rgbToHex(r, g, b) {
  const toHexByte = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`.toUpperCase();
}

export function oklchToHex(l, c, h) {
  const rgb = oklchToRgb(l, c, h);
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

export function isValidHex(hex) {
  return typeof hex === 'string' && HEX_RE.test(hex.trim());
}

export function hexToRgb(hex) {
  if (typeof hex !== 'string') return { r: 0, g: 0, b: 0 };
  let clean = hex.replace(/^#/, '').trim().toLowerCase();
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$|^[0-9a-f]{8}$/.test(clean)) {
    return { r: 0, g: 0, b: 0 };
  }
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (clean.length === 8) {
    clean = clean.slice(0, 6);
  }
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToOklab(r, g, b) {
  const lr = srgbChannelToLinear(clamp(r, 0, 255) / 255);
  const lg = srgbChannelToLinear(clamp(g, 0, 255) / 255);
  const lb = srgbChannelToLinear(clamp(b, 0, 255) / 255);

  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function hexToOklch(hex) {
  const rgb = hexToRgb(hex);
  const lab = rgbToOklab(rgb.r, rgb.g, rgb.b);
  const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
  const isAchromatic = c < 0.0005;
  let h = isAchromatic ? 0 : (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return {
    l: round(clamp(lab.L, 0, 1), 4),
    c: isAchromatic ? 0 : round(c, 4),
    h: isAchromatic ? 0 : round(h % 360, 2),
  };
}

export function relativeLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map((v) => srgbChannelToLinear(clamp(v, 0, 255) / 255));
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function contrastRatio(rgbA, rgbB) {
  if (!rgbA || !rgbB) return 1;
  const l1 = relativeLuminance(rgbA.r, rgbA.g, rgbA.b);
  const l2 = relativeLuminance(rgbB.r, rgbB.g, rgbB.b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function getWcagChecks(rgb) {
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 0, g: 0, b: 0 };
  const vsWhite = contrastRatio(rgb, white);
  const vsBlack = contrastRatio(rgb, black);
  return {
    vsWhite: round(vsWhite, 2),
    vsBlack: round(vsBlack, 2),
    bestFg: vsWhite >= vsBlack ? 'white' : 'black',
    checks: [
      { label: 'White (AA)', ratio: vsWhite, min: WCAG_THRESHOLDS.AA, pass: vsWhite >= WCAG_THRESHOLDS.AA },
      { label: 'White (Large)', ratio: vsWhite, min: WCAG_THRESHOLDS.AA_LARGE, pass: vsWhite >= WCAG_THRESHOLDS.AA_LARGE },
      { label: 'Black (AA)', ratio: vsBlack, min: WCAG_THRESHOLDS.AA, pass: vsBlack >= WCAG_THRESHOLDS.AA },
      { label: 'Black (Large)', ratio: vsBlack, min: WCAG_THRESHOLDS.AA_LARGE, pass: vsBlack >= WCAG_THRESHOLDS.AA_LARGE },
      { label: 'White (AAA)', ratio: vsWhite, min: WCAG_THRESHOLDS.AAA, pass: vsWhite >= WCAG_THRESHOLDS.AAA },
      { label: 'Black (AAA)', ratio: vsBlack, min: WCAG_THRESHOLDS.AAA, pass: vsBlack >= WCAG_THRESHOLDS.AAA },
    ],
  };
}

/**
 * Generates the 10-step design token scale (50..900) with gamut status & P3 values.
 * @param {{l:number, c:number, h:number}} base
 * @param {'srgb'|'p3'} targetGamut
 */
export function generateScale(base, targetGamut = 'p3') {
  const b = normalizeColor(base);
  const gamutTarget = targetGamut === 'srgb' ? 'srgb' : 'p3';
  const scale = {};

  for (const step of SCALE_STEPS) {
    const cfg = SCALE_MAP[step];
    const targetL = cfg.l !== null ? cfg.l : b.l;
    const targetC = b.c * cfg.cFactor;
    const mapped = gamutMap(targetL, targetC, b.h, gamutTarget);
    const rgb = oklchToRgb(mapped.l, mapped.c, mapped.h);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    const p3 = oklchToP3Css(mapped.l, mapped.c, mapped.h);
    const gamut = getGamutStatus(mapped.l, mapped.c, mapped.h);

    scale[step] = Object.freeze({
      step,
      l: mapped.l,
      c: mapped.c,
      h: mapped.h,
      rgb: Object.freeze(rgb),
      hex,
      p3,
      gamut,
      css: formatOklch(mapped.l, mapped.c, mapped.h),
      fg: mapped.l > 0.6 ? 'dark' : 'light',
    });
  }

  return Object.freeze(scale);
}

/**
 * Computes resolved values for Chromatic Laboratory's semantic tint/shade scale.
 */
export function generateSemanticScale(base) {
  const b = normalizeColor(base);
  const lab = oklchToOklab(b.l, b.c, b.h);
  const baseCss = formatOklch(b.l, b.c, b.h);

  return Object.freeze(
    SEMANTIC_SCALE_CONFIG.map((item) => {
      if (!item.target) {
        const rgb = oklchToRgb(b.l, b.c, b.h);
        return Object.freeze({
          ...item,
          l: b.l,
          c: b.c,
          h: b.h,
          css: baseCss,
          mixCss: baseCss,
          hex: rgbToHex(rgb.r, rgb.g, rgb.b),
          gamut: getGamutStatus(b.l, b.c, b.h),
          fg: b.l > 0.6 ? 'dark' : 'light',
        });
      }

      // Mix in OKLab space to mirror CSS color-mix(in oklch, base p%, white/black)
      const baseWeight = (100 - item.mixPercent) / 100;
      const targetWeight = item.mixPercent / 100;
      const targetL = item.target === 'white' ? 1 : 0;
      const mixedL = clamp(lab.L * baseWeight + targetL * targetWeight, 0, 1);
      const mixedA = lab.a * baseWeight;
      const mixedB = lab.b * baseWeight;
      const mixedC = Math.sqrt(mixedA * mixedA + mixedB * mixedB);
      const mixedH = b.h;
      const rgb = oklchToRgb(mixedL, mixedC, mixedH);

      return Object.freeze({
        ...item,
        l: round(mixedL, 4),
        c: round(mixedC, 4),
        h: round(mixedH, 2),
        css: formatOklch(mixedL, mixedC, mixedH),
        mixCss: `color-mix(in oklch, ${baseCss} ${100 - item.mixPercent}%, ${item.target})`,
        hex: rgbToHex(rgb.r, rgb.g, rgb.b),
        gamut: getGamutStatus(mixedL, mixedC, mixedH),
        fg: mixedL > 0.6 ? 'dark' : 'light',
      });
    })
  );
}
