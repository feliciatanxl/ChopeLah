/**
 * Tiny SVG drawing kit for ChopeLah's studio product renders.
 * One light source (top-left), one floor, one shadow model — so all 40+
 * products read as a single photographed set.
 */
export function createCanvas(name) {
  let n = 0;
  const defs = [];
  const id = (p = 'g') => `${name}-${p}${(n += 1)}`;

  const linear = (stops, { x1 = 0, y1 = 0, x2 = 0, y2 = 1, units } = {}) => {
    const gid = id('l');
    defs.push(
      `<linearGradient id="${gid}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${units ? ` gradientUnits="${units}"` : ''}>${stops
        .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
        .join('')}</linearGradient>`,
    );
    return `url(#${gid})`;
  };
  const radial = (stops, { cx = 0.5, cy = 0.5, r = 0.5, fx, fy, units } = {}) => {
    const gid = id('r');
    defs.push(
      `<radialGradient id="${gid}" cx="${cx}" cy="${cy}" r="${r}"${fx != null ? ` fx="${fx}" fy="${fy}"` : ''}${units ? ` gradientUnits="${units}"` : ''}>${stops
        .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
        .join('')}</radialGradient>`,
    );
    return `url(#${gid})`;
  };
  const blur = (sd) => {
    const fid = id('f');
    defs.push(`<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`);
    return `url(#${fid})`;
  };
  const clip = (shape) => {
    const cid = id('c');
    defs.push(`<clipPath id="${cid}">${shape}</clipPath>`);
    return `url(#${cid})`;
  };

  /** Soft contact shadow + wider ambient shadow on the floor. */
  const shadow = (cx, cy, rx, ry = rx * 0.12, strength = 1) => {
    const f1 = blur(Math.max(6, rx * 0.06));
    const f2 = blur(Math.max(2, rx * 0.02));
    return `<ellipse cx="${cx}" cy="${cy + 4}" rx="${rx * 1.08}" ry="${ry * 1.6}" fill="#0b1226" opacity="${0.12 * strength}" filter="${f1}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.86}" ry="${ry * 0.55}" fill="#0b1226" opacity="${0.28 * strength}" filter="${f2}"/>`;
  };

  /** Material presets: [highlight, mid, shade]. */
  const MAT = {
    black: ['#4a4f58', '#2a2e35', '#16191e'],
    graphite: ['#6c727c', '#454a53', '#2b2f36'],
    silver: ['#f4f6f8', '#d9dde3', '#aeb4bd'],
    space: ['#8e939b', '#62676f', '#3f434a'],
    white: ['#ffffff', '#f1f3f6', '#d5dae2'],
    midnight: ['#465065', '#2c3446', '#1a2030'],
  };
  const mat = (m, dir = 'diag') => {
    const [a, b, c] = Array.isArray(m) ? m : MAT[m];
    const d = dir === 'v' ? { x1: 0, y1: 0, x2: 0, y2: 1 } : dir === 'h' ? { x1: 0, y1: 0, x2: 1, y2: 0 } : { x1: 0.1, y1: 0, x2: 0.8, y2: 1 };
    return linear(
      [
        [0, a],
        [0.45, b],
        [1, c],
      ],
      d,
    );
  };
  /** Top sheen overlay for a rounded rect. */
  const sheen = (x, y, w, h, r, o = 0.35) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${linear([
      [0, '#fff', o],
      [0.35, '#fff', 0],
    ])}"/>`;
  const rrect = (x, y, w, h, r, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;

  /** Camera lens seen from the front. */
  const lens = (cx, cy, r, { barrel = 'black', ring = '#1c1f24', accent = null } = {}) => {
    const glass = radial(
      [
        [0, '#3b4a7a'],
        [0.35, '#1a2140'],
        [0.75, '#0a0d1a'],
        [1, '#050608'],
      ],
      { cx: 0.42, cy: 0.38, r: 0.6 },
    );
    const coat = radial(
      [
        [0, '#7a5cff', 0.0],
        [0.55, '#5f7bff', 0.25],
        [0.8, '#26d0a0', 0.18],
        [1, '#000', 0],
      ],
      { cx: 0.6, cy: 0.62, r: 0.55 },
    );
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${mat(barrel)}"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.93}" fill="none" stroke="${ring}" stroke-width="${r * 0.12}" stroke-dasharray="${r * 0.035} ${r * 0.035}" opacity="0.9"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.8}" fill="${mat('graphite')}"/>
      ${accent ? `<circle cx="${cx}" cy="${cy}" r="${r * 0.82}" fill="none" stroke="${accent}" stroke-width="${r * 0.025}"/>` : ''}
      <circle cx="${cx}" cy="${cy}" r="${r * 0.7}" fill="#0d0f13"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="${glass}"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="${coat}"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.28}" fill="#05060a" opacity="0.85"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="2"/>
      <ellipse cx="${cx - r * 0.22}" cy="${cy - r * 0.26}" rx="${r * 0.2}" ry="${r * 0.11}" transform="rotate(-35 ${cx - r * 0.22} ${cy - r * 0.26})" fill="#fff" opacity="0.55"/>
      <circle cx="${cx + r * 0.25}" cy="${cy + r * 0.22}" r="${r * 0.05}" fill="#fff" opacity="0.35"/>
      <path d="M ${cx - r * 0.86} ${cy - r * 0.3} A ${r * 0.9} ${r * 0.9} 0 0 1 ${cx - r * 0.2} ${cy - r * 0.88}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="${r * 0.03}" stroke-linecap="round"/>`;
  };

  const svg = (body, { w = 800, h = 600, title = '' } = {}) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"${title ? ` aria-label="${title}"` : ''}><defs>${defs.join('')}</defs>${body}</svg>`;

  return { id, linear, radial, blur, clip, shadow, mat, sheen, rrect, lens, svg, MAT };
}
