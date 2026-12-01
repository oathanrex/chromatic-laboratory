import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOklch,
  gamutMap,
  generateScale,
  generateSemanticScale,
  getGamutStatus,
  getWcagChecks,
  hexToOklch,
  hexToRgb,
  maxChromaInGamut,
  normalizeColor,
  oklchToHex,
  oklchToP3Css,
  oklchToRgb,
} from '../js/color-engine.js';
import {
  exportCssVariables,
  exportFigmaTokens,
  exportTailwindV3,
  exportTailwindV4,
  exportW3CDesignTokens,
} from '../js/exporters.js';

test('OKLCH <-> sRGB/HEX roundtrip preserves #6366F1', () => {
  const oklch = hexToOklch('#6366F1');
  const back = oklchToHex(oklch.l, oklch.c, oklch.h);
  assert.equal(back, '#6366F1');
});

test('hexToRgb supports 3, 6, 8 char and rejects invalid', () => {
  assert.deepEqual(hexToRgb('#F80'), { r: 255, g: 136, b: 0 });
  assert.deepEqual(hexToRgb('#FF880080'), { r: 255, g: 136, b: 0 });
  assert.deepEqual(hexToRgb('xyz'), { r: 0, g: 0, b: 0 });
});

test('normalizeColor converts legacy 0-100 lightness into 0-1', () => {
  const norm = normalizeColor({ l: 65, c: 0.2, h: 165 });
  assert.equal(norm.l, 0.65);
  assert.equal(norm.c, 0.2);
  assert.equal(norm.h, 165);
});

test('Display-P3 gamut detection classifies sRGB, P3-only, and out-of-P3', () => {
  // Neutral/moderate chroma sits inside sRGB
  assert.equal(getGamutStatus(0.65, 0.08, 165), 'srgb');
  // Vivid green oklch(0.85, 0.32, 145) is outside sRGB but inside Display-P3
  assert.equal(getGamutStatus(0.85, 0.32, 145), 'p3');
  // Extreme chroma exceeds Display-P3
  assert.equal(getGamutStatus(0.7, 0.4, 145), 'out');
});

test('maxChromaInGamut has P3 >= sRGB and gamutMap clamps cleanly', () => {
  const srgbMax = maxChromaInGamut(0.7, 145, 'srgb');
  const p3Max = maxChromaInGamut(0.7, 145, 'p3');
  assert.ok(p3Max > srgbMax, `Expected P3 max (${p3Max}) > sRGB max (${srgbMax})`);

  const mappedSrgb = gamutMap(0.7, 0.39, 145, 'srgb');
  assert.equal(getGamutStatus(mappedSrgb.l, mappedSrgb.c, mappedSrgb.h), 'srgb');

  const mappedP3 = gamutMap(0.7, 0.39, 145, 'p3');
  assert.notEqual(getGamutStatus(mappedP3.l, mappedP3.c, mappedP3.h), 'out');
});

test('oklchToP3Css outputs valid CSS color(display-p3 ...) string', () => {
  const p3 = oklchToP3Css(0.65, 0.16, 165);
  assert.match(p3, /^color\(display-p3 \d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?\)$/);
});

test('generateScale produces frozen 50..900 steps and semantic scale produces 9 steps', () => {
  const base = { l: 0.65, c: 0.16, h: 165 };
  const scale = generateScale(base, 'p3');
  assert.equal(Object.keys(scale).length, 10);
  assert.ok(Object.isFrozen(scale[500]));
  assert.match(scale[500].css, /^oklch\(/);

  const semantic = generateSemanticScale(base);
  assert.equal(semantic.length, 9);
  assert.equal(semantic[4].id, 'base');
});

test('WCAG contrast checks identify black vs white correctly', () => {
  const light = getWcagChecks({ r: 255, g: 255, b: 255 });
  assert.equal(light.bestFg, 'black');
  assert.equal(light.vsBlack, 21);

  const dark = getWcagChecks({ r: 0, g: 0, b: 0 });
  assert.equal(dark.bestFg, 'white');
  assert.equal(dark.vsWhite, 21);
});

test('Exporters generate valid Tailwind v4 @theme, W3C DTCG JSON, CSS, Figma, and Tailwind v3', () => {
  const base = { l: 0.65, c: 0.16, h: 165 };
  const scale = generateScale(base, 'p3');
  const semantic = generateSemanticScale(base);

  const tw4 = exportTailwindV4(scale, semantic, base, 'emerald');
  assert.match(tw4, /@theme \{/);
  assert.match(tw4, /--color-emerald-500: oklch\(/);
  assert.match(tw4, /--color-emerald-tint-1: oklch\(/);

  const w3cRaw = exportW3CDesignTokens(scale, semantic, base, 'emerald');
  const w3c = JSON.parse(w3cRaw);
  assert.equal(w3c.$schema, 'https://tr.designtokens.org/format/');
  assert.equal(w3c.color.emerald.scale['500'].$type, 'color');
  assert.equal(w3c.color.emerald.scale['500'].$value.colorSpace, 'oklch');
  assert.ok(w3c.color.emerald.scale['500'].$extensions['dev.oathanrex.chromatic'].displayP3);

  const css = exportCssVariables(scale, semantic, base, 'emerald');
  assert.match(css, /:root \{/);
  assert.match(css, /color-mix\(in oklch,/);

  const figma = JSON.parse(exportFigmaTokens(scale, semantic, base, 'emerald'));
  assert.equal(figma.emerald['500'].type, 'color');

  const tw3 = exportTailwindV3(scale, semantic, base, 'emerald');
  assert.match(tw3, /module\.exports = \{/);
});

test('oklchToRgb handles extreme lightness bounds', () => {
  assert.deepEqual(oklchToRgb(0, 0.2, 165), { r: 0, g: 0, b: 0 });
  assert.deepEqual(oklchToRgb(1, 0.2, 165), { r: 255, g: 255, b: 255 });
  assert.equal(formatOklch(0.65, 0.16, 165, 0.5), 'oklch(0.65 0.16 165 / 50%)');
});

test('hexToOklch zeroes chroma and hue on achromatic colors', () => {
  const white = hexToOklch('#FFFFFF');
  assert.equal(white.c, 0);
  assert.equal(white.h, 0);
  const gray = hexToOklch('#808080');
  assert.equal(gray.c, 0);
  assert.equal(gray.h, 0);
});
