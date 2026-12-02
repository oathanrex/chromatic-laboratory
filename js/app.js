/**
 * Chromatic Laboratory — Application Controller
 * @author Oathan Rex (https://oathanrex.github.io)
 * @license MIT
 */

import {
  ALPHAS,
  DEFAULT_COLOR,
  MAX_CHROMA,
  SCALE_STEPS,
  clamp,
  formatOklch,
  gamutMap,
  generateScale,
  generateSemanticScale,
  getGamutStatus,
  getWcagChecks,
  hexToOklch,
  isValidHex,
  maxChromaInGamut,
  normalizeColor,
  normalizeHue,
  oklchToHex,
  oklchToP3Css,
  oklchToRgb,
  round,
} from './color-engine.js';
import { EXPORT_FORMATS, generateExport } from './exporters.js';

const STORAGE_KEY = 'chromatic-laboratory-v2';

const state = {
  color: { ...DEFAULT_COLOR },
  scaleGamut: 'p3',
  selectedStep: 500,
  exportFormat: 'tailwind4',
  tokenPrefix: 'brand',
  appTheme: 'dark',
  previewTheme: 'light',
  blendMode: 'multiply',
  blendLightBg: true,
  scale: null,
  semanticScale: null,
};

const $ = (id) => document.getElementById(id);

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.dataset.open = 'true';
  toastTimer = setTimeout(() => {
    el.dataset.open = 'false';
  }, 2200);
}

function execCommandCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
  document.body.appendChild(ta);
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

async function copyText(text, label = 'Copied') {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`);
      return true;
    }
  } catch {
    // Fallback below
  }
  const ok = execCommandCopy(text);
  showToast(ok ? `${label} copied to clipboard` : 'Copy failed — please copy manually');
  return ok;
}

function checkOklchSupport() {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', 'oklch(0.65 0.16 165)');
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        color: state.color,
        scaleGamut: state.scaleGamut,
        exportFormat: state.exportFormat,
        tokenPrefix: state.tokenPrefix,
        appTheme: state.appTheme,
        previewTheme: state.previewTheme,
      })
    );
  } catch {
    // Ignore quota errors
  }
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved?.color) state.color = normalizeColor(saved.color);
      if (saved?.scaleGamut === 'srgb' || saved?.scaleGamut === 'p3') state.scaleGamut = saved.scaleGamut;
      if (saved?.exportFormat && EXPORT_FORMATS[saved.exportFormat]) state.exportFormat = saved.exportFormat;
      if (typeof saved?.tokenPrefix === 'string' && saved.tokenPrefix.trim()) state.tokenPrefix = saved.tokenPrefix.trim();
      if (saved?.appTheme === 'dark' || saved?.appTheme === 'light') state.appTheme = saved.appTheme;
      if (saved?.previewTheme === 'dark' || saved?.previewTheme === 'light') state.previewTheme = saved.previewTheme;
    }
  } catch {
    // Ignore corrupted storage
  }

  const params = new URLSearchParams(window.location.search);
  const gamutParam = params.get('gamut');
  if (gamutParam === 'srgb' || gamutParam === 'p3') state.scaleGamut = gamutParam;
  const prefixParam = params.get('prefix');
  if (typeof prefixParam === 'string' && prefixParam.trim()) state.tokenPrefix = prefixParam.trim();

  const hexParam = params.get('hex') || params.get('color');
  if (hexParam && isValidHex(hexParam)) {
    state.color = hexToOklch(hexParam);
    return;
  }

  const l = params.get('l');
  const c = params.get('c');
  const h = params.get('h');
  if (l !== null || c !== null || h !== null) {
    state.color = normalizeColor({
      l: l !== null ? Number(l) : DEFAULT_COLOR.l,
      c: c !== null ? Number(c) : DEFAULT_COLOR.c,
      h: h !== null ? Number(h) : DEFAULT_COLOR.h,
    });
  }
}

function renderAppTheme() {
  const isLight = state.appTheme === 'light';
  document.documentElement.dataset.theme = state.appTheme;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isLight ? '#f4f5f8' : '#08080c');
  $('appThemeLabel').textContent = isLight ? 'Theme: Light' : 'Theme: Dark';
  $('appThemeIcon').innerHTML = isLight
    ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />'
    : '<circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />';
}

function recomputeScales() {
  state.scale = generateScale(state.color, state.scaleGamut);
  state.semanticScale = generateSemanticScale(state.color);
}

function renderSidebar() {
  const { l, c, h } = state.color;
  const oklchCss = formatOklch(l, c, h);
  const hex = oklchToHex(l, c, h);
  const gamut = getGamutStatus(l, c, h);
  const maxSrgb = maxChromaInGamut(l, h, 'srgb');
  const maxP3 = maxChromaInGamut(l, h, 'p3');

  $('previewSwatch').style.backgroundColor = oklchCss;
  $('oklchText').textContent = oklchCss;
  $('hexText').textContent = hex;
  const ring = $('hexPickerRing');
  const nativePicker = $('nativeHexPicker');
  if (ring) ring.style.backgroundColor = hex;
  if (nativePicker && /^#[0-9a-f]{6}$/i.test(hex)) nativePicker.value = hex;

  $('sliderL').value = String(l);
  if (document.activeElement !== $('inputL')) $('inputL').value = String(round(l, 3));
  $('sliderC').value = String(c);
  if (document.activeElement !== $('inputC')) $('inputC').value = String(round(c, 3));
  $('sliderH').value = String(h);
  if (document.activeElement !== $('inputH')) $('inputH').value = String(round(h, 1));
  $('scaleGamutSelect').value = state.scaleGamut;

  const cSlider = $('sliderC');
  cSlider.style.setProperty('--c-min', formatOklch(l, 0, h));
  cSlider.style.setProperty('--c-max', formatOklch(l, MAX_CHROMA, h));

  // Header & Panel Gamut Indicator
  const badge = $('headerGamutBadge');
  badge.className = `gamut-badge gamut-badge--${gamut}`;
  const gamutLabels = { srgb: 'sRGB Safe', p3: 'Display-P3 Wide', out: 'Out of P3' };
  $('headerGamutText').textContent = gamutLabels[gamut];

  const statusText = {
    srgb: 'Fits inside sRGB & P3',
    p3: 'Wide-gamut Display-P3 only',
    out: 'Exceeds Display-P3 (clipped)',
  };
  $('gamutStatusLine').textContent = statusText[gamut];
  $('gamutMaxLine').textContent = `sRGB ≤ ${maxSrgb.toFixed(3)} | P3 ≤ ${maxP3.toFixed(3)}`;

  const srgbPct = clamp((maxSrgb / MAX_CHROMA) * 100, 0, 100);
  const p3Pct = clamp((maxP3 / MAX_CHROMA) * 100, srgbPct, 100);
  const curPct = clamp((c / MAX_CHROMA) * 100, 0, 99);

  $('meterSrgb').style.width = `${srgbPct}%`;
  $('meterP3').style.left = `${srgbPct}%`;
  $('meterP3').style.width = `${Math.max(0, p3Pct - srgbPct)}%`;
  $('meterCursor').style.left = `calc(${curPct}% - 1.5px)`;

  // Sync preset active states
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    const match =
      Math.abs(Number(btn.dataset.l) - l) < 0.005 &&
      Math.abs(Number(btn.dataset.c) - c) < 0.005 &&
      Math.abs(Number(btn.dataset.h) - h) < 0.5;
    btn.setAttribute('aria-pressed', String(match));
  });
}

function renderScale() {
  const strip = $('scaleStrip');
  const frag = document.createDocumentFragment();

  for (const step of SCALE_STEPS) {
    const d = state.scale[step];
    const isSelected = step === state.selectedStep;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn tone--${d.fg}`;
    btn.dataset.step = String(step);
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(isSelected));
    btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    btn.style.backgroundColor = d.css;

    const top = document.createElement('span');
    top.className = 'swatch-btn__step';
    top.textContent = String(step);

    const bot = document.createElement('span');
    bot.className = 'swatch-btn__hex';
    bot.textContent = d.hex;

    btn.appendChild(top);
    btn.appendChild(bot);

    if (d.gamut !== 'srgb') {
      const badge = document.createElement('span');
      badge.className = 'swatch-btn__gamut';
      badge.textContent = d.gamut === 'p3' ? 'P3' : 'CLIP';
      btn.appendChild(badge);
    }

    frag.appendChild(btn);
  }

  strip.innerHTML = '';
  strip.appendChild(frag);
}

function renderInspector() {
  const d = state.scale[state.selectedStep];
  if (!d) return;
  const wcag = getWcagChecks(d.rgb);
  const items = [
    { label: 'Step', value: `${d.step} (${d.gamut.toUpperCase()})` },
    { label: 'OKLCH', value: d.css, copy: true },
    { label: 'sRGB HEX', value: d.hex, copy: true },
    { label: 'Display-P3', value: d.p3, copy: true },
    { label: 'RGB', value: `rgb(${d.rgb.r}, ${d.rgb.g}, ${d.rgb.b})`, copy: true },
    { label: 'Best Text', value: `${wcag.bestFg} (${Math.max(wcag.vsWhite, wcag.vsBlack)}:1)` },
  ];

  const insp = $('swatchInspector');
  const frag = document.createDocumentFragment();

  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'inspector__item';

    const lbl = document.createElement('span');
    lbl.className = 'inspector__label';
    lbl.textContent = item.label;

    const valWrap = document.createElement('span');
    valWrap.className = 'inspector__val';

    if (item.copy) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--ghost btn--xs';
      btn.style.fontFamily = 'var(--mono)';
      btn.textContent = item.value;
      btn.title = `Copy ${item.label}`;
      btn.addEventListener('click', () => copyText(item.value, item.label));
      valWrap.appendChild(btn);
    } else {
      valWrap.textContent = item.value;
    }

    row.appendChild(lbl);
    row.appendChild(valWrap);
    frag.appendChild(row);
  }

  insp.innerHTML = '';
  insp.appendChild(frag);
}

function renderSemanticScale() {
  const strip = $('semanticStrip');
  const frag = document.createDocumentFragment();

  for (const item of state.semanticScale) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sem-card tone--${item.fg}${item.id === 'base' ? ' sem-card--base' : ''}`;
    btn.style.backgroundColor = item.css;
    btn.title = `Copy ${item.mixCss}`;
    btn.addEventListener('click', () => copyText(item.mixCss, item.label));

    const name = document.createElement('span');
    name.className = 'sem-card__name';
    name.textContent = item.label;

    const meta = document.createElement('span');
    meta.className = 'sem-card__meta';
    meta.textContent = item.mixPercent > 0 ? `${item.mixPercent}% ${item.target}` : item.hex;

    btn.appendChild(name);
    btn.appendChild(meta);
    frag.appendChild(btn);
  }

  strip.innerHTML = '';
  strip.appendChild(frag);
}

function renderAlphaVariants() {
  const b = state.scale[500];
  if (!b) return;
  const grid = $('alphaGrid');
  const frag = document.createDocumentFragment();

  for (const pct of ALPHAS) {
    const css = formatOklch(b.l, b.c, b.h, pct / 100);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'alpha-tile';
    tile.setAttribute('role', 'listitem');
    tile.addEventListener('click', () => copyText(css, `Alpha ${pct}%`));

    const check = document.createElement('div');
    check.className = 'alpha-tile__check';

    const fill = document.createElement('div');
    fill.className = 'alpha-tile__fill';
    fill.style.backgroundColor = css;

    const pctEl = document.createElement('span');
    pctEl.className = 'alpha-tile__pct';
    pctEl.textContent = `${pct}%`;

    const hint = document.createElement('span');
    hint.className = 'alpha-tile__copy';
    hint.textContent = 'Copy OKLCH';

    fill.appendChild(pctEl);
    fill.appendChild(hint);
    tile.appendChild(check);
    tile.appendChild(fill);
    frag.appendChild(tile);
  }

  grid.innerHTML = '';
  grid.appendChild(frag);
}

function renderWcag() {
  const d = state.scale[state.selectedStep];
  if (!d) return;
  $('wcagTargetLabel').textContent = `Selected step ${d.step} (${d.hex})`;

  const { checks } = getWcagChecks(d.rgb);
  const grid = $('wcagGrid');
  const frag = document.createDocumentFragment();

  for (const ck of checks) {
    const card = document.createElement('div');
    card.className = 'wcag-card';

    const left = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'wcag-card__name';
    name.textContent = ck.label;
    const ratio = document.createElement('span');
    ratio.className = 'wcag-card__ratio';
    ratio.textContent = `${round(ck.ratio, 2)}:1 (min ${ck.min}:1)`;
    left.appendChild(name);
    left.appendChild(ratio);

    const badge = document.createElement('span');
    badge.className = `badge badge--${ck.pass ? 'pass' : 'fail'}`;
    badge.textContent = ck.pass ? 'PASS' : 'FAIL';

    card.appendChild(left);
    card.appendChild(badge);
    frag.appendChild(card);
  }

  grid.innerHTML = '';
  grid.appendChild(frag);
}

function renderUiPreview() {
  const sc = state.scale;
  const isLight = state.previewTheme === 'light';
  $('previewLightBtn').setAttribute('aria-pressed', String(isLight));
  $('previewDarkBtn').setAttribute('aria-pressed', String(!isLight));

  const bg = isLight ? sc[50] : sc[900];
  const subtle = isLight ? sc[100] : sc[800];
  const fg = isLight ? sc[900] : sc[50];
  const muted = isLight ? sc[700] : sc[300];
  const primary = sc[500];

  const cards = [
    {
      bg: bg.css,
      fg: fg.css,
      eyebrow: 'Buttons & Actions',
      render(body) {
        const row = document.createElement('div');
        row.className = 'ui-card__btns';

        const b1 = document.createElement('span');
        b1.className = 'ui-btn';
        b1.textContent = 'Primary CTA';
        b1.style.backgroundColor = primary.css;
        b1.style.color = primary.fg === 'dark' ? '#0b0c10' : '#ffffff';

        const b2 = document.createElement('span');
        b2.className = 'ui-btn';
        b2.textContent = 'Outline';
        b2.style.border = `2px solid ${primary.css}`;
        b2.style.color = isLight ? sc[700].css : sc[300].css;

        const b3 = document.createElement('span');
        b3.className = 'ui-btn';
        b3.textContent = 'Subtle Pill';
        b3.style.backgroundColor = subtle.css;
        b3.style.color = isLight ? sc[800].css : sc[200].css;

        row.appendChild(b1);
        row.appendChild(b2);
        row.appendChild(b3);
        body.appendChild(row);
      },
    },
    {
      bg: bg.css,
      fg: fg.css,
      eyebrow: 'Typography Hierarchy',
      render(body) {
        const h = document.createElement('h3');
        h.textContent = 'Perceptual Heading';
        h.style.color = isLight ? sc[800].css : sc[100].css;
        const p = document.createElement('p');
        p.textContent = `Readable body copy tested on ${state.previewTheme} surface tokens.`;
        p.style.color = muted.css;
        body.appendChild(h);
        body.appendChild(p);
      },
    },
    {
      bg: primary.css,
      fg: primary.fg === 'dark' ? '#0b0c10' : '#ffffff',
      eyebrow: 'Brand Surface (500)',
      render(body) {
        const h = document.createElement('h3');
        h.textContent = 'High-Impact Banner';
        const p = document.createElement('p');
        p.textContent = `Foreground auto-selected for ${primary.css}.`;
        p.style.opacity = '0.9';
        body.appendChild(h);
        body.appendChild(p);
      },
    },
    {
      bg: subtle.css,
      fg: fg.css,
      eyebrow: isLight ? 'Subtle Card (100)' : 'Elevated Card (800)',
      render(body) {
        const h = document.createElement('h3');
        h.textContent = 'Notification Callout';
        h.style.color = isLight ? sc[800].css : sc[200].css;
        const p = document.createElement('p');
        p.textContent = 'Balanced chroma keeps surfaces calm without muddy grays.';
        p.style.color = isLight ? sc[700].css : sc[300].css;
        body.appendChild(h);
        body.appendChild(p);
      },
    },
  ];

  const grid = $('uiPreviewGrid');
  const frag = document.createDocumentFragment();
  for (const c of cards) {
    const card = document.createElement('div');
    card.className = 'ui-card';
    card.style.backgroundColor = c.bg;
    card.style.color = c.fg;

    const eb = document.createElement('div');
    eb.className = 'ui-card__eyebrow';
    eb.textContent = c.eyebrow;
    card.appendChild(eb);
    c.render(card);
    frag.appendChild(card);
  }

  grid.innerHTML = '';
  grid.appendChild(frag);
}

function renderInterpolationAndBlend() {
  const { l, c, h } = state.color;
  const h2 = normalizeHue(h + 180);
  const c1 = formatOklch(l, c, h);
  const c2 = formatOklch(l, c, h2);

  const rgb1 = oklchToRgb(l, c, h);
  const rgb2 = oklchToRgb(l, c, h2);

  const modes = [
    {
      name: 'OKLCH Shorter Hue',
      desc: 'Perceptual shortest arc around hue wheel',
      bg: `linear-gradient(to right in oklch shorter hue, ${c1}, ${c2})`,
      calcColor: (t) => {
        let d = h2 - h;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        return formatOklch(l, c, normalizeHue(h + d * t));
      },
    },
    {
      name: 'OKLCH Longer Hue',
      desc: 'Full spectrum sweep across wheel',
      bg: `linear-gradient(to right in oklch longer hue, ${c1}, ${c2})`,
      calcColor: (t) => {
        let d = h2 - h;
        if (d > 0 && d <= 180) d -= 360;
        else if (d < 0 && d >= -180) d += 360;
        return formatOklch(l, c, normalizeHue(h + d * t));
      },
    },
    {
      name: 'sRGB Comparison',
      desc: 'Legacy sRGB linear mix (gray dead-zone)',
      bg: `linear-gradient(to right in srgb, ${c1}, ${c2})`,
      calcColor: (t) => {
        const r = Math.round(rgb1.r + (rgb2.r - rgb1.r) * t);
        const g = Math.round(rgb1.g + (rgb2.g - rgb1.g) * t);
        const b = Math.round(rgb1.b + (rgb2.b - rgb1.b) * t);
        return `rgb(${r}, ${g}, ${b})`;
      },
    },
  ];

  const grid = $('interpGrid');
  const frag = document.createDocumentFragment();

  for (const m of modes) {
    const card = document.createElement('div');
    card.className = 'interp-card';

    const grad = document.createElement('div');
    grad.className = 'interp-card__grad';
    grad.style.background = m.bg;

    const steps = document.createElement('div');
    steps.className = 'interp-card__steps';
    for (let i = 0; i <= 8; i++) {
      const sw = document.createElement('div');
      sw.className = 'interp-card__step';
      sw.style.backgroundColor = m.calcColor(i / 8);
      steps.appendChild(sw);
    }

    const meta = document.createElement('div');
    meta.className = 'interp-card__meta';
    const ti = document.createElement('div');
    ti.className = 'interp-card__title';
    ti.textContent = m.name;
    const de = document.createElement('div');
    de.className = 'interp-card__desc';
    de.textContent = m.desc;
    meta.appendChild(ti);
    meta.appendChild(de);

    card.appendChild(grad);
    card.appendChild(steps);
    card.appendChild(meta);
    frag.appendChild(card);
  }

  grid.innerHTML = '';
  grid.appendChild(frag);

  // Triadic Blend Mode circles driven by live OKLCH color
  const tri1 = formatOklch(l, Math.max(0.12, c), h);
  const tri2 = formatOklch(l, Math.max(0.12, c), normalizeHue(h + 120));
  const tri3 = formatOklch(l, Math.max(0.12, c), normalizeHue(h + 240));

  for (const [id, bg] of [
    ['blendC1', tri1],
    ['blendC2', tri2],
    ['blendC3', tri3],
  ]) {
    const el = $(id);
    el.style.backgroundColor = bg;
    el.style.mixBlendMode = state.blendMode;
  }
  $('blendStage').classList.toggle('blend-stage--light', state.blendLightBg);
  $('blendBgBtn').textContent = state.blendLightBg ? 'Dark BG' : 'Light BG';
}

function renderExporters() {
  const cfg = EXPORT_FORMATS[state.exportFormat];
  $('exportFilename').textContent = cfg.filename;
  $('exportCode').textContent = generateExport(
    state.exportFormat,
    state.scale,
    state.semanticScale,
    state.color,
    state.tokenPrefix
  );
  document.querySelectorAll('#exportTabs .tab-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.format === state.exportFormat));
  });
}

let rafId = null;
function scheduleRender() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = null;
    recomputeScales();
    renderSidebar();
    renderScale();
    renderInspector();
    renderSemanticScale();
    renderAlphaVariants();
    renderWcag();
    renderUiPreview();
    renderInterpolationAndBlend();
    renderExporters();
    saveState();
  });
}

function updateChannel(channel, rawValue) {
  if (typeof rawValue === 'string' && rawValue.trim() === '') return;
  const val = Number(rawValue);
  if (!Number.isFinite(val)) return;
  if (channel === 'l') state.color.l = round(clamp(val, 0, 1), 4);
  if (channel === 'c') state.color.c = round(clamp(val, 0, MAX_CHROMA), 4);
  if (channel === 'h') state.color.h = round(normalizeHue(val), 2);
  $('hexError').textContent = '';
  scheduleRender();
}

function bindEvents() {
  for (const [sliderId, inputId, ch, decimals] of [
    ['sliderL', 'inputL', 'l', 3],
    ['sliderC', 'inputC', 'c', 3],
    ['sliderH', 'inputH', 'h', 1],
  ]) {
    $(sliderId).addEventListener('input', (e) => updateChannel(ch, e.target.value));
    $(inputId).addEventListener('input', (e) => updateChannel(ch, e.target.value));
    $(inputId).addEventListener('blur', (e) => {
      e.target.value = String(round(state.color[ch], decimals));
    });
  }

  $('scaleGamutSelect').addEventListener('change', (e) => {
    state.scaleGamut = e.target.value === 'srgb' ? 'srgb' : 'p3';
    scheduleRender();
  });

  $('clampSrgbBtn').addEventListener('click', () => {
    state.color = gamutMap(state.color.l, state.color.c, state.color.h, 'srgb');
    $('hexError').textContent = '';
    showToast('Snapped chroma to sRGB boundary');
    scheduleRender();
  });

  $('clampP3Btn').addEventListener('click', () => {
    state.color = gamutMap(state.color.l, state.color.c, state.color.h, 'p3');
    $('hexError').textContent = '';
    showToast('Snapped chroma to Display-P3 boundary');
    scheduleRender();
  });

  $('copyOklchBtn').addEventListener('click', () =>
    copyText(formatOklch(state.color.l, state.color.c, state.color.h), 'OKLCH')
  );
  $('copyHexBtn').addEventListener('click', () =>
    copyText(oklchToHex(state.color.l, state.color.c, state.color.h), 'HEX')
  );
  $('copyP3Btn').addEventListener('click', () =>
    copyText(oklchToP3Css(state.color.l, state.color.c, state.color.h), 'Display-P3')
  );

  const convertHex = () => {
    const raw = $('hexInput').value.trim();
    const errEl = $('hexError');
    if (!isValidHex(raw)) {
      errEl.textContent = 'Enter a valid 3, 6, or 8 digit HEX color (e.g. #0D6E52).';
      return;
    }
    errEl.textContent = '';
    state.color = hexToOklch(raw);
    scheduleRender();
  };
  $('hexConvertBtn').addEventListener('click', convertHex);
  $('hexInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') convertHex();
  });
  const nativeHexPicker = $('nativeHexPicker');
  if (nativeHexPicker) {
    nativeHexPicker.addEventListener('input', (e) => {
      const val = e.target.value;
      if (isValidHex(val)) {
        $('hexInput').value = val.toUpperCase();
        $('hexError').textContent = '';
        state.color = hexToOklch(val);
        scheduleRender();
      }
    });
  }

  $('presetsGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    state.color = normalizeColor({
      l: Number(btn.dataset.l),
      c: Number(btn.dataset.c),
      h: Number(btn.dataset.h),
    });
    $('hexError').textContent = '';
    scheduleRender();
  });

  $('scaleStrip').addEventListener('click', (e) => {
    const btn = e.target.closest('.swatch-btn');
    if (!btn) return;
    state.selectedStep = Number(btn.dataset.step);
    renderScale();
    renderInspector();
    renderWcag();
  });

  $('scaleStrip').addEventListener('keydown', (e) => {
    const idx = SCALE_STEPS.indexOf(state.selectedStep);
    if (idx === -1) return;
    let next = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % SCALE_STEPS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + SCALE_STEPS.length) % SCALE_STEPS.length;
    else return;
    e.preventDefault();
    state.selectedStep = SCALE_STEPS[next];
    renderScale();
    renderInspector();
    renderWcag();
    $('scaleStrip').querySelector(`[data-step="${state.selectedStep}"]`)?.focus();
  });

  $('appThemeBtn').addEventListener('click', () => {
    state.appTheme = state.appTheme === 'dark' ? 'light' : 'dark';
    renderAppTheme();
    saveState();
  });

  $('previewLightBtn').addEventListener('click', () => {
    if (state.previewTheme === 'light') return;
    state.previewTheme = 'light';
    renderUiPreview();
    saveState();
  });

  $('previewDarkBtn').addEventListener('click', () => {
    if (state.previewTheme === 'dark') return;
    state.previewTheme = 'dark';
    renderUiPreview();
    saveState();
  });

  $('blendModeSelect').addEventListener('change', (e) => {
    state.blendMode = e.target.value;
    renderInterpolationAndBlend();
  });

  $('blendBgBtn').addEventListener('click', () => {
    state.blendLightBg = !state.blendLightBg;
    renderInterpolationAndBlend();
  });

  $('tokenPrefixInput').addEventListener('input', (e) => {
    state.tokenPrefix = e.target.value;
    renderExporters();
    saveState();
  });

  $('exportTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    const fmt = btn.dataset.format;
    if (EXPORT_FORMATS[fmt]) {
      state.exportFormat = fmt;
      renderExporters();
      saveState();
    }
  });

  $('copyExportBtn').addEventListener('click', () => {
    const code = $('exportCode').textContent;
    copyText(code, EXPORT_FORMATS[state.exportFormat].label);
  });

  $('downloadExportBtn').addEventListener('click', () => {
    const cfg = EXPORT_FORMATS[state.exportFormat];
    const code = $('exportCode').textContent;
    const blob = new Blob([code], { type: cfg.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cfg.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${cfg.filename}`);
  });

  let shareLabelTimer = null;
  $('shareBtn').addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('l', String(round(state.color.l, 3)));
    url.searchParams.set('c', String(round(state.color.c, 3)));
    url.searchParams.set('h', String(round(state.color.h, 1)));
    if (state.scaleGamut !== 'p3') url.searchParams.set('gamut', state.scaleGamut);
    if (state.tokenPrefix && state.tokenPrefix !== 'brand') url.searchParams.set('prefix', state.tokenPrefix);
    const shareUrl = url.toString();

    try {
      window.history.replaceState(null, '', shareUrl);
    } catch {
      // Ignore on opaque/file origins
    }

    const copied = await copyText(shareUrl, 'Share URL');
    clearTimeout(shareLabelTimer);
    $('shareLabel').textContent = copied ? 'Link Copied!' : 'URL Updated';
    shareLabelTimer = setTimeout(() => {
      $('shareLabel').textContent = 'Share URL';
    }, 1800);

    if (!copied) {
      window.prompt('Copy this shareable URL:', shareUrl);
    }
  });
}

function init() {
  if (!checkOklchSupport()) {
    $('browserAlert').hidden = false;
  }
  loadInitialState();
  renderAppTheme();
  $('tokenPrefixInput').value = state.tokenPrefix;
  bindEvents();
  scheduleRender();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
