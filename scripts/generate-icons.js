/**
 * Parametric icon generator (official specs, no raw files).
 * Tune `PARAMS` below + argparse flags; re-run to re-render all icons.
 * Uses rsvg-convert (SVG→PNG) with ImageMagick / Inkscape fallbacks.
 * Specs: manifest 128 (256 Retina), commands 16 (14+1pad), activity 24.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

/**
 * @typedef {{stroke: string, strokeWidth: number, cornerRadius: number, accent: string, background: string, gridGap: number}} Params
 * @typedef {{name: string, shape: string, x?: number, y?: number, w?: number, h?: number, cx?: number, cy?: number, r?: number, d?: string, points?: string, opacity?: number}} Cell
 */

// ---- TUNE THESE to restyle everything (no XML editing) ----
/** @type {Params} */
const PARAMS = {
  stroke: '#FFFFFF',
  strokeWidth: 1.6,
  cornerRadius: 3.5,
  accent: '#C80000',
  background: '#1A1A1A',
  gridGap: 0,
};

/** @param {string} flag @returns {string|undefined} */
function flag(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** @param {Record<string, unknown>} [overrides] @returns {Params} */
function mergedParams(overrides) {
  const p = { ...PARAMS };
  if (flag('--stroke')) p.stroke = /** @type {string} */ (flag('--stroke'));
  if (flag('--accent')) p.accent = /** @type {string} */ (flag('--accent'));
  if (flag('--background')) p.background = /** @type {string} */ (flag('--background'));
  if (flag('--stroke-width')) p.strokeWidth = Number(flag('--stroke-width'));
  if (flag('--radius')) p.cornerRadius = Number(flag('--radius'));
  return Object.assign(p, overrides ?? {});
}

/**
 * @param {Params} p
 * @param {number} size
 * @param {Cell[]} cells
 * @param {boolean} dark
 * @returns {string}
 */
function buildSvg(p, size, cells, dark) {
  const small = size <= 24;
  const fg = small ? 'currentColor' : p.stroke;
  const elements = cells.map((c) => cellSvg(c, fg, p.strokeWidth)).join('\n');
  const frame = small
    ? ''
    : `<rect width="16" height="16" rx="${p.cornerRadius}" fill="${dark ? p.background : '#FFFFFF'}" stroke="${dark ? p.accent : '#CCCCCC'}" stroke-width="${p.strokeWidth * 0.5}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 16 16">${frame}${elements}</svg>`;
}

/**
 * @param {Cell} c
 * @param {string} fg
 * @param {number} sw
 * @returns {string}
 */
function cellSvg(c, fg, sw) {
  const s = `stroke="${fg}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  if (c.shape === 'rect')
    return `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="1" ${s}/>`;
  if (c.shape === 'circle') return `<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" ${s}/>`;
  if (c.shape === 'path') return `<path d="${c.d}" ${s}/>`;
  if (c.shape === 'line') return `<line x1="${c.x}" y1="${c.y}" x2="${c.w}" y2="${c.h}" ${s}/>`;
  return `<polygon points="${c.points}" ${s}/>`;
}

/** @type {Record<string, Cell[]>} */
const CELLS = {
  spark: [
    {
      name: 'spark',
      shape: 'polygon',
      points: '8,2 9.5,6.5 14,8 9.5,9.5 8,14 6.5,9.5 2,8 6.5,6.5',
    },
    { name: 'dot', shape: 'circle', cx: 8, cy: 8, r: 1.2 },
  ],
  plus: [
    { name: 'h', shape: 'line', x: 4, y: 8, w: 12, h: 8 },
    { name: 'v', shape: 'line', x: 8, y: 4, w: 8, h: 12 },
  ],
  gear: [
    { name: 'ring', shape: 'circle', cx: 8, cy: 8, r: 3.5 },
    {
      name: 'spokes',
      shape: 'path',
      d: 'M8 1v3M8 12v3M1 8h3M12 8h3M3 3l2.1 2.1M10.9 10.9L13 13M13 3l-2.1 2.1M5.1 10.9L3 13',
    },
  ],
  sound: [
    { name: 'cone', shape: 'path', d: 'M3 10V6h2l5-4v12l-5-4H3z' },
    { name: 'arc', shape: 'path', d: 'M12 5a4 4 0 0 1 0 6' },
  ],
  sliders: [
    { name: 'l1', shape: 'line', x: 2, y: 5, w: 14, h: 5 },
    { name: 'l2', shape: 'line', x: 2, y: 11, w: 14, h: 11 },
    { name: 'd1', shape: 'circle', cx: 6, cy: 5, r: 1.2 },
    { name: 'd2', shape: 'circle', cx: 10, cy: 11, r: 1.2 },
  ],
  cost: [
    { name: 'box', shape: 'rect', x: 3, y: 8, w: 10, h: 6 },
    { name: 'bar', shape: 'line', x: 5, y: 8, w: 5, h: 5 },
    { name: 'bar2', shape: 'line', x: 8, y: 8, w: 8, h: 5 },
  ],
  exportUp: [
    { name: 'tray', shape: 'rect', x: 3, y: 10, w: 10, h: 4 },
    { name: 'arrow', shape: 'path', d: 'M8 9V2M4.5 5.5L8 2l3.5 3.5' },
  ],
  importDown: [
    { name: 'tray', shape: 'rect', x: 3, y: 10, w: 10, h: 4 },
    { name: 'arrow', shape: 'path', d: 'M8 2v7M4.5 5.5L8 9l3.5-3.5' },
  ],
  flag: [
    { name: 'pole', shape: 'line', x: 4, y: 3, w: 4, h: 13 },
    { name: 'cloth', shape: 'polygon', points: '4,3 13,3 13,8 4,8' },
  ],
  chat: [
    { name: 'bubble', shape: 'rect', x: 2, y: 4, w: 12, h: 8 },
    { name: 'tail', shape: 'path', d: 'M5 12l-2 2v-2' },
    { name: 'dots', shape: 'line', x: 5, y: 8, w: 11, h: 8 },
  ],
  axiom: [
    { name: 'diamond', shape: 'polygon', points: '8,1.5 14.5,8 8,14.5 1.5,8' },
    { name: 'inner', shape: 'polygon', points: '8,5 11,8 8,11 5,8' },
  ],
};

/** @param {string} _file @returns {string} */
function rendererFor(_file) {
  if (fs.existsSync('/usr/bin/rsvg-convert')) return 'rsvg';
  if (fs.existsSync('/usr/bin/inkscape')) return 'inkscape';
  if (fs.existsSync('/usr/bin/convert')) return 'convert';
  throw new Error(
    'No SVG renderer found: install via pkexec apt-get install -y inkscape librsvg2-bin imagemagick'
  );
}

/**
 * @param {string} svgPath
 * @param {string} pngPath
 * @param {number} size
 * @returns {void}
 */
function renderPng(svgPath, pngPath, size) {
  const r = rendererFor(svgPath);
  if (r === 'rsvg')
    spawnSync(
      '/usr/bin/rsvg-convert',
      ['-w', String(size), '-h', String(size), svgPath, '-o', pngPath],
      { stdio: 'inherit' }
    );
  if (r === 'inkscape')
    spawnSync(
      '/usr/bin/inkscape',
      [svgPath, '-o', pngPath, '-w', String(size), '-h', String(size)],
      { stdio: 'inherit' }
    );
  if (r === 'convert')
    spawnSync(
      '/usr/bin/convert',
      ['-background', 'none', '-resize', `${size}x${size}`, svgPath, pngPath],
      { stdio: 'inherit' }
    );
}

/** @param {string} dir @returns {void} */
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/** @returns {void} */
function main() {
  const p = mergedParams();
  const media = path.join(ROOT, 'media');
  const images = path.join(ROOT, 'images');
  ensureDir(media);
  ensureDir(images);
  /** @type {Array<[string, string]>} */
  const commands = [
    ['helloWorld', 'spark'],
    ['newTask', 'plus'],
    ['openSettings', 'gear'],
    ['testSound', 'sound'],
    ['openSettingsUi', 'sliders'],
    ['costReport', 'cost'],
    ['exportSession', 'exportUp'],
    ['importSession', 'importDown'],
    ['createCheckpoint', 'flag'],
  ];
  for (const [name, kind] of commands) {
    const cells = CELLS[kind] ?? CELLS.spark;
    const svgDark = buildSvg(p, 16, cells, true);
    const svgLight = buildSvg(p, 16, cells, false);
    fs.writeFileSync(path.join(media, `${name}-dark.svg`), svgDark);
    fs.writeFileSync(path.join(media, `${name}-light.svg`), svgLight);
  }
  fs.writeFileSync(path.join(media, 'activity-dark.svg'), buildSvg(p, 24, CELLS.axiom, true));
  fs.writeFileSync(path.join(media, 'activity-light.svg'), buildSvg(p, 24, CELLS.axiom, false));
  fs.writeFileSync(path.join(media, 'chat-dark.svg'), buildSvg(p, 16, CELLS.chat, true));
  fs.writeFileSync(path.join(media, 'chat-light.svg'), buildSvg(p, 16, CELLS.chat, false));
  const master = path.join(images, 'icon-master.svg');
  fs.writeFileSync(master, buildSvg(p, 256, CELLS.axiom, true));
  renderPng(master, path.join(images, 'icon.png'), 256);
  renderPng(master, path.join(images, 'icon-128.png'), 128);
  console.log(`Rendered icons into images/ + media/ (stroke=${p.stroke} accent=${p.accent})`);
}

if (require.main === module) main();
module.exports = { buildSvg, mergedParams, PARAMS, CELLS };
