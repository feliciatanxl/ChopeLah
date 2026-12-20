/* Cameras, imaging and computing renders. */
import { createCanvas } from './kit.mjs';

const FLOOR = 505;

/* ------------------------------------------------------------ Mirrorless */
function mirrorless(name, { body = 'black', style = 'rangefinder', accent = null, lensR = 108, grip = 'left' } = {}) {
  const k = createCanvas(name);
  const bx = 190, by = 230, bw = 420, bh = 205;
  const bodyFill = k.mat(body);
  const leather = k.linear([[0, '#2b2f36'], [1, '#14171b']]);
  const texture = k.id('p');
  const pattern = `<pattern id="${texture}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#000" opacity="0.35"/></pattern>`;
  const hump =
    style === 'slr'
      ? `<path d="M ${bx + 140} ${by + 4} L ${bx + 168} ${by - 52} Q ${bx + 175} ${by - 62} ${bx + 188} ${by - 62} L ${bx + 262} ${by - 62} Q ${bx + 275} ${by - 62} ${bx + 282} ${by - 52} L ${bx + 310} ${by + 4} Z" fill="${bodyFill}"/>
         <path d="M ${bx + 172} ${by - 46} L ${bx + 278} ${by - 46}" stroke="#fff" stroke-opacity="0.25" stroke-width="2"/>
         <rect x="${bx + 196}" y="${by - 78}" width="58" height="18" rx="3" fill="${k.mat('graphite')}"/>`
      : `<rect x="${bx + 300}" y="${by - 30}" width="96" height="40" rx="9" fill="${bodyFill}"/>
         <rect x="${bx + 312}" y="${by - 20}" width="72" height="20" rx="5" fill="#0d0f13" opacity="0.8"/>`;
  const dials =
    style === 'slr'
      ? `<rect x="${bx + 34}" y="${by - 20}" width="56" height="22" rx="6" fill="${k.mat('graphite', 'v')}"/>
         <rect x="${bx + 330}" y="${by - 24}" width="60" height="26" rx="7" fill="${k.mat('graphite', 'v')}"/>
         <rect x="${bx + 342}" y="${by - 30}" width="36" height="8" rx="3" fill="${k.mat('silver', 'v')}"/>`
      : `<rect x="${bx + 30}" y="${by - 22}" width="70" height="24" rx="7" fill="${k.mat('graphite', 'v')}"/>
         <rect x="${bx + 150}" y="${by - 14}" width="34" height="16" rx="3" fill="${k.mat('graphite', 'v')}"/>
         <rect x="${bx + 210}" y="${by - 26}" width="66" height="28" rx="8" fill="${k.mat('graphite', 'v')}"/>`;
  const gripX = grip === 'left' ? bx - 8 : bx + bw - 110;
  const lx = style === 'slr' ? bx + bw / 2 + 15 : bx + bw - 175;
  const ly = by + bh / 2 + 18;
  const body2 = `
    ${k.shadow(400, FLOOR, 250, 24)}
    <defs>${pattern}</defs>
    ${hump}
    ${dials}
    <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="26" fill="${bodyFill}"/>
    ${k.sheen(bx, by, bw, bh, 26, 0.32)}
    <rect x="${gripX}" y="${by + 6}" width="118" height="${bh - 6}" rx="34" fill="${leather}"/>
    <rect x="${gripX}" y="${by + 6}" width="118" height="${bh - 6}" rx="34" fill="url(#${texture})"/>
    <rect x="${gripX + 6}" y="${by + 10}" width="30" height="${bh - 30}" rx="14" fill="#fff" opacity="0.06"/>
    <rect x="${bx + 10}" y="${by + bh - 26}" width="${bw - 20}" height="16" rx="8" fill="#000" opacity="0.18"/>
    <circle cx="${gripX + 92}" cy="${by + 34}" r="7" fill="${accent ?? '#c93b2f'}" opacity="${accent ? 1 : 0.85}"/>
    <circle cx="${lx + 8}" cy="${ly + 10}" r="${lensR + 8}" fill="#000" opacity="0.25" filter="${k.blur(6)}"/>
    <circle cx="${lx}" cy="${ly}" r="${lensR + 14}" fill="${k.mat('graphite')}"/>
    <circle cx="${lx}" cy="${ly}" r="${lensR + 14}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2"/>
    ${k.lens(lx, ly, lensR, { accent })}
  `;
  return k.svg(body2);
}

/* ------------------------------------------------------------ DJI Osmo Pocket 3 */
function pocket3(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 90, 14)}
    <rect x="345" y="210" width="110" height="295" rx="40" fill="${k.mat('black')}"/>
    ${k.sheen(345, 210, 110, 295, 40, 0.28)}
    <rect x="356" y="250" width="88" height="150" rx="14" fill="#07080b"/>
    <rect x="360" y="254" width="80" height="142" rx="11" fill="${k.linear([[0, '#2a3b7a'], [0.5, '#6d84ff'], [1, '#ffd37a']], { x1: 0, y1: 0, x2: 1, y2: 1 })}"/>
    <path d="M 360 360 Q 400 320 440 345 L 440 396 L 360 396 Z" fill="#101828" opacity="0.35"/>
    <circle cx="400" cy="440" r="17" fill="${k.mat('graphite')}"/>
    <circle cx="400" cy="440" r="7" fill="#c93b2f"/>
    <rect x="368" y="470" width="64" height="8" rx="4" fill="#000" opacity="0.4"/>
    <path d="M 330 150 Q 330 100 400 100 Q 470 100 470 150 L 470 190 Q 470 214 446 214 L 354 214 Q 330 214 330 190 Z" fill="${k.mat('black')}"/>
    <rect x="352" y="72" width="96" height="96" rx="30" fill="${k.mat('graphite')}"/>
    ${k.lens(400, 120, 36)}
    <rect x="380" y="200" width="40" height="18" rx="6" fill="#16191e"/>
  `);
}

/* ------------------------------------------------------------ GoPro */
function gopro(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 160, 20)}
    <rect x="262" y="250" width="290" height="230" rx="38" fill="${k.mat('black')}"/>
    <rect x="252" y="240" width="290" height="230" rx="38" fill="${k.mat(['#3a3f48', '#22262c', '#121418'])}"/>
    ${k.sheen(252, 240, 290, 230, 38, 0.25)}
    <rect x="270" y="262" width="104" height="70" rx="12" fill="#05060a"/>
    <rect x="276" y="268" width="92" height="58" rx="8" fill="${k.linear([[0, '#1f8cff'], [1, '#4fe0c8']], { x1: 0, y1: 0, x2: 1, y2: 1 })}" opacity="0.9"/>
    <text x="322" y="304" font-family="Arial, sans-serif" font-weight="700" font-size="16" text-anchor="middle" fill="#fff">5.3K60</text>
    <rect x="390" y="270" width="136" height="136" rx="22" fill="${k.mat('graphite')}"/>
    <rect x="396" y="276" width="124" height="124" rx="18" fill="#0b0d10"/>
    ${k.lens(458, 338, 46)}
    <text x="290" y="448" font-family="Arial, sans-serif" font-weight="700" font-size="20" fill="#2e7bff" letter-spacing="2">HERO</text>
    <rect x="500" y="430" width="22" height="22" rx="11" fill="#c93b2f"/>
    <rect x="268" y="226" width="64" height="20" rx="6" fill="#1d2024"/>
  `);
}

/* ------------------------------------------------------------ Drone */
function drone(name) {
  const k = createCanvas(name);
  const prop = (cx, cy) => `
    <ellipse cx="${cx}" cy="${cy}" rx="118" ry="12" fill="#5a6070" opacity="0.18" filter="${k.blur(2)}"/>
    <ellipse cx="${cx}" cy="${cy}" rx="105" ry="6" fill="${k.linear([[0, '#7c828c', 0], [0.5, '#7c828c', 0.7], [1, '#7c828c', 0]], { x1: 0, y1: 0, x2: 1, y2: 0 })}"/>
    <rect x="${cx - 10}" y="${cy - 4}" width="20" height="16" rx="5" fill="${k.mat('graphite')}"/>`;
  return k.svg(`
    ${k.shadow(400, FLOOR, 220, 18, 0.8)}
    <path d="M 300 330 L 170 300 L 160 312 L 290 352 Z" fill="${k.mat('graphite')}"/>
    <path d="M 500 330 L 630 300 L 640 312 L 510 352 Z" fill="${k.mat('graphite')}"/>
    <path d="M 310 380 L 190 420 L 196 436 L 320 400 Z" fill="${k.mat('space')}"/>
    <path d="M 490 380 L 610 420 L 604 436 L 480 400 Z" fill="${k.mat('space')}"/>
    <rect x="156" y="300" width="30" height="40" rx="10" fill="${k.mat('graphite')}"/>
    <rect x="614" y="300" width="30" height="40" rx="10" fill="${k.mat('graphite')}"/>
    <rect x="176" y="416" width="30" height="36" rx="10" fill="${k.mat('space')}"/>
    <rect x="594" y="416" width="30" height="36" rx="10" fill="${k.mat('space')}"/>
    ${prop(171, 296)}${prop(629, 296)}${prop(191, 410)}${prop(609, 410)}
    <path d="M 300 320 Q 300 285 340 280 L 460 280 Q 500 285 500 320 L 505 400 Q 500 430 460 432 L 340 432 Q 300 430 295 400 Z" fill="${k.mat(['#9aa0aa', '#626872', '#3b4048'])}"/>
    ${k.sheen(300, 280, 200, 150, 40, 0.3)}
    <rect x="330" y="300" width="140" height="14" rx="7" fill="#1a1d22" opacity="0.55"/>
    <rect x="352" y="410" width="96" height="58" rx="18" fill="${k.mat('black')}"/>
    ${k.lens(400, 440, 24)}
    <circle cx="335" cy="352" r="8" fill="#0b0d10"/><circle cx="465" cy="352" r="8" fill="#0b0d10"/>
  `);
}

/* ------------------------------------------------------------ Gimbal */
function gimbal(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 120, 16)}
    <rect x="365" y="330" width="70" height="175" rx="22" fill="${k.mat('black')}"/>
    ${k.sheen(365, 330, 70, 175, 22, 0.25)}
    <rect x="378" y="360" width="44" height="44" rx="10" fill="#0b0d10"/>
    <circle cx="400" cy="382" r="12" fill="${k.mat('graphite')}"/>
    <rect x="388" y="420" width="24" height="10" rx="5" fill="#c93b2f"/>
    <rect x="378" y="268" width="44" height="70" rx="14" fill="${k.mat('graphite')}"/>
    <path d="M 400 270 L 400 230 Q 400 210 420 210 L 560 210 Q 580 210 580 230 L 580 270" fill="none" stroke="${k.mat('graphite')}" stroke-width="30" stroke-linecap="round"/>
    <rect x="555" y="228" width="50" height="60" rx="14" fill="${k.mat('black')}"/>
    <path d="M 580 290 L 580 330 Q 580 350 560 350 L 300 350" fill="none" stroke="${k.mat('space')}" stroke-width="22" stroke-linecap="round"/>
    <rect x="260" y="190" width="230" height="130" rx="20" fill="${k.mat('black')}"/>
    ${k.sheen(260, 190, 230, 130, 20, 0.3)}
    <rect x="254" y="196" width="64" height="124" rx="22" fill="#15181c"/>
    <circle cx="420" cy="258" r="62" fill="${k.mat('graphite')}"/>
    ${k.lens(420, 258, 52)}
    <rect x="300" y="322" width="200" height="16" rx="6" fill="${k.mat('silver', 'v')}"/>
  `);
}

/* ------------------------------------------------------------ Tripod */
function tripod(name) {
  const k = createCanvas(name);
  const leg = (x2, y2, w = 16) => `<path d="M 400 250 L ${x2} ${y2}" stroke="${k.mat('graphite', 'h')}" stroke-width="${w}" stroke-linecap="round"/><path d="M 400 250 L ${x2} ${y2}" stroke="#fff" stroke-opacity="0.18" stroke-width="3" stroke-linecap="round" transform="translate(-4 0)"/>`;
  return k.svg(`
    ${k.shadow(400, FLOOR, 200, 14, 0.7)}
    ${leg(250, 500)}${leg(560, 500)}${leg(410, 515, 18)}
    <rect x="388" y="260" width="24" height="34" rx="6" fill="#1a1d22"/>
    <circle cx="250" cy="500" r="9" fill="#15171b"/><circle cx="560" cy="500" r="9" fill="#15171b"/><circle cx="410" cy="515" r="10" fill="#15171b"/>
    <rect x="388" y="150" width="24" height="110" rx="8" fill="${k.mat('graphite', 'h')}"/>
    <rect x="360" y="232" width="80" height="30" rx="10" fill="${k.mat('black')}"/>
    <circle cx="400" cy="128" r="34" fill="${k.radial([[0, '#7a808a'], [0.5, '#3a3f47'], [1, '#16191d']], { cx: 0.35, cy: 0.3, r: 0.75 })}"/>
    <rect x="350" y="76" width="100" height="22" rx="6" fill="${k.mat('graphite', 'v')}"/>
    <rect x="356" y="64" width="88" height="14" rx="4" fill="#c7ccd4"/>
    <path d="M 430 140 L 480 170" stroke="${k.mat('graphite')}" stroke-width="10" stroke-linecap="round"/>
  `);
}

/* ------------------------------------------------------------ LED lantern light */
function ledKit(name) {
  const k = createCanvas(name);
  const glow = k.radial([[0, '#ffffff'], [0.6, '#fffaf0'], [1, '#efe7d6']], { cx: 0.4, cy: 0.38, r: 0.7 });
  return k.svg(`
    ${k.shadow(400, FLOOR, 170, 12, 0.6)}
    <path d="M 400 330 L 300 500 M 400 330 L 500 500 M 400 330 L 405 505" stroke="#22262c" stroke-width="8" stroke-linecap="round"/>
    <rect x="392" y="250" width="16" height="200" rx="5" fill="${k.mat('graphite', 'h')}"/>
    <rect x="384" y="300" width="32" height="22" rx="6" fill="#16191d"/>
    <circle cx="400" cy="190" r="128" fill="#fff8e6" opacity="0.6" filter="${k.blur(26)}"/>
    <ellipse cx="400" cy="185" rx="128" ry="118" fill="${glow}"/>
    <path d="M 290 130 Q 400 100 510 130 M 276 185 Q 400 160 524 185 M 290 240 Q 400 215 510 240" stroke="#d8cfbc" stroke-width="2" fill="none" opacity="0.7"/>
    <ellipse cx="400" cy="185" rx="128" ry="118" fill="none" stroke="#e3dccb" stroke-width="2"/>
    <rect x="360" y="290" width="80" height="42" rx="10" fill="${k.mat('black')}"/>
    <rect x="372" y="300" width="36" height="12" rx="3" fill="#ffb347"/>
    <ellipse cx="350" cy="140" rx="46" ry="30" fill="#fff" opacity="0.8"/>
  `);
}

/* ------------------------------------------------------------ Insta360 */
function insta360(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 70, 12)}
    <rect x="352" y="120" width="96" height="385" rx="30" fill="${k.mat('black')}"/>
    ${k.sheen(352, 120, 96, 385, 30, 0.25)}
    <circle cx="400" cy="185" r="52" fill="${k.mat('graphite')}"/>
    <circle cx="400" cy="185" r="44" fill="${k.radial([[0, '#5b6dab'], [0.4, '#1b2148'], [0.85, '#07091a'], [1, '#020308']], { cx: 0.4, cy: 0.35, r: 0.65 })}"/>
    <ellipse cx="384" cy="166" rx="16" ry="9" transform="rotate(-30 384 166)" fill="#fff" opacity="0.6"/>
    <path d="M 360 192 A 44 44 0 0 0 440 192" fill="none" stroke="#c3a35c" stroke-width="2" opacity="0.6"/>
    <rect x="368" y="262" width="64" height="86" rx="10" fill="#05060a"/>
    <rect x="372" y="266" width="56" height="78" rx="7" fill="${k.linear([[0, '#ff9f4a'], [1, '#3155f5']], { x1: 0, y1: 0, x2: 1, y2: 1 })}" opacity="0.85"/>
    <circle cx="400" cy="378" r="14" fill="${k.mat('graphite')}"/>
    <circle cx="400" cy="378" r="5" fill="#f5c542"/>
    <rect x="384" y="430" width="32" height="40" rx="8" fill="#16191d"/>
  `);
}

/* ------------------------------------------------------------ Laptops */
function laptop(name, { shell = 'silver', wallpaper = ['#4b6cff', '#9fb4ff', '#ffe477'], deck = null, accent = null, notch = true } = {}) {
  const k = createCanvas(name);
  const sx = 190, sy = 92, sw = 420, sh = 278;
  const wp = k.linear([[0, wallpaper[0]], [0.55, wallpaper[1]], [1, wallpaper[2]]], { x1: 0, y1: 0, x2: 1, y2: 1 });
  const wave = k.linear([[0, '#ffffff', 0.55], [1, '#ffffff', 0]], { x1: 0, y1: 0, x2: 1, y2: 0 });
  const deckFill = deck ? k.mat(deck, 'v') : k.mat(shell, 'v');
  const keyRows = [];
  for (let r = 0; r < 5; r += 1) {
    const t = r / 5;
    const y = 384 + r * 8.5;
    const x0 = 214 - t * 22;
    const x1 = 586 + t * 22;
    const keys = 14;
    const kw = (x1 - x0) / keys;
    for (let c = 0; c < keys; c += 1) keyRows.push(`<rect x="${(x0 + c * kw + 1.2).toFixed(1)}" y="${y.toFixed(1)}" width="${(kw - 2.4).toFixed(1)}" height="6.2" rx="1.4" fill="#16181c" opacity="0.92"/>`);
  }
  return k.svg(`
    ${k.shadow(400, 470, 320, 20)}
    <rect x="${sx - 8}" y="${sy - 8}" width="${sw + 16}" height="${sh + 14}" rx="22" fill="${k.mat(shell)}"/>
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="14" fill="#07080b"/>
    <rect x="${sx + 10}" y="${sy + 10}" width="${sw - 20}" height="${sh - 20}" rx="6" fill="${wp}"/>
    <path d="M ${sx + 10} ${sy + 190} C ${sx + 120} ${sy + 120}, ${sx + 250} ${sy + 250}, ${sx + sw - 10} ${sy + 150} L ${sx + sw - 10} ${sy + sh - 10} L ${sx + 10} ${sy + sh - 10} Z" fill="${wave}" opacity="0.6"/>
    <path d="M ${sx + 10} ${sy + 230} C ${sx + 160} ${sy + 170}, ${sx + 280} ${sy + 270}, ${sx + sw - 10} ${sy + 200} L ${sx + sw - 10} ${sy + sh - 10} L ${sx + 10} ${sy + sh - 10} Z" fill="#101828" opacity="0.18"/>
    ${notch ? `<rect x="${400 - 32}" y="${sy}" width="64" height="12" rx="5" fill="#07080b"/>` : `<circle cx="400" cy="${sy + 5}" r="2.5" fill="#2a2e35"/>`}
    <path d="M ${sx + 10} ${sy + 10} L ${sx + 170} ${sy + 10} L ${sx + 60} ${sy + sh - 10} L ${sx + 10} ${sy + sh - 10} Z" fill="#fff" opacity="0.06"/>
    <path d="M 174 378 L 626 378 L 676 438 L 124 438 Z" fill="${deckFill}"/>
    <path d="M 174 378 L 626 378 L 630 383 L 170 383 Z" fill="#000" opacity="0.18"/>
    ${keyRows.join('')}
    <path d="M 340 428 L 460 428 L 464 436 L 336 436 Z" fill="#000" opacity="0.08"/>
    ${accent ? `<circle cx="400" cy="410" r="3.2" fill="${accent}"/>` : ''}
    <path d="M 124 438 L 676 438 L 668 452 Q 664 456 656 456 L 144 456 Q 136 456 132 452 Z" fill="${k.mat(shell, 'v')}"/>
    <rect x="360" y="438" width="80" height="6" rx="3" fill="#000" opacity="0.14"/>
  `);
}

export const PRODUCTS_A = {
  'camera-sony-a6400': () => mirrorless('a6400', { body: 'black', style: 'rangefinder', lensR: 104 }),
  'camera-canon-r50': () => mirrorless('r50', { body: 'white', style: 'slr', lensR: 100, accent: '#c93b2f' }),
  'camera-fujifilm-xs20': () => mirrorless('xs20', { body: 'black', style: 'slr', lensR: 96, accent: '#b9bec6' }),
  'camera-dji-pocket-3': () => pocket3('pocket3'),
  'camera-gopro-hero12': () => gopro('gopro'),
  'drone-dji-mini-4': () => drone('drone'),
  'gimbal-dji-rs4-mini': () => gimbal('gimbal'),
  'tripod-manfrotto': () => tripod('tripod'),
  'light-led-kit': () => ledKit('led'),
  'camera-insta360-x4': () => insta360('x4'),
  'laptop-macbook-air': () => laptop('mba', { shell: 'silver', wallpaper: ['#2b4bd8', '#8aa2ff', '#ffe9a8'] }),
  'laptop-macbook-pro': () => laptop('mbp', { shell: 'space', wallpaper: ['#1b1440', '#8b3dff', '#ff8a3d'] }),
  'laptop-thinkpad': () => laptop('x1', { shell: 'black', wallpaper: ['#0f1b3d', '#1f4fa8', '#6ad1ff'], accent: '#e2231a', notch: false }),
  'laptop-dell-xps': () => laptop('xps', { shell: 'silver', deck: 'black', wallpaper: ['#0b3d6b', '#1aa3d9', '#c3f0ff'], notch: false }),
};
