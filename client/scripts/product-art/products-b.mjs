/* Audio, XR, IoT, events, creative and networking renders. */
import { createCanvas } from './kit.mjs';

const FLOOR = 505;

/* ------------------------------------------------------------ Wireless clip mics */
function clipMics(name, { shape = 'square', caseOn = false } = {}) {
  const k = createCanvas(name);
  const tx = (x, y, s = 1, label = '') => {
    const w = 120 * s, h = 120 * s;
    return shape === 'square'
      ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${22 * s}" fill="${k.mat('black')}"/>
         ${k.sheen(x, y, w, h, 22 * s, 0.25)}
         <circle cx="${x + w * 0.66}" cy="${y + h * 0.34}" r="${22 * s}" fill="#101215"/>
         ${Array.from({ length: 5 }, (_, i) => `<circle cx="${x + w * 0.66}" cy="${y + h * 0.34}" r="${(4 + i * 4) * s}" fill="none" stroke="#2c3037" stroke-width="${1.4 * s}"/>`).join('')}
         <rect x="${x + 14 * s}" y="${y + h - 30 * s}" width="${30 * s}" height="${8 * s}" rx="${4 * s}" fill="#32c96a" opacity="0.9"/>
         ${label ? `<text x="${x + 16 * s}" y="${y + 36 * s}" font-family="Arial, sans-serif" font-size="${13 * s}" font-weight="700" fill="#8a9099">${label}</text>` : ''}`
      : `<rect x="${x}" y="${y}" width="${80 * s}" height="${120 * s}" rx="${40 * s}" fill="${k.mat('graphite')}"/>
         ${k.sheen(x, y, 80 * s, 120 * s, 40 * s, 0.3)}
         <circle cx="${x + 40 * s}" cy="${y + 34 * s}" r="${16 * s}" fill="#0b0d10"/>
         <rect x="${x + 22 * s}" y="${y + 70 * s}" width="${36 * s}" height="${30 * s}" rx="${8 * s}" fill="#07080b"/>
         <rect x="${x + 25 * s}" y="${y + 73 * s}" width="${30 * s}" height="${24 * s}" rx="${6 * s}" fill="#3155f5" opacity="0.7"/>`;
  };
  if (caseOn) {
    return k.svg(`
      ${k.shadow(400, FLOOR, 250, 18)}
      <rect x="170" y="300" width="300" height="190" rx="46" fill="${k.mat('black')}"/>
      ${k.sheen(170, 300, 300, 190, 46, 0.25)}
      <rect x="196" y="320" width="248" height="62" rx="20" fill="#0b0d10"/>
      <circle cx="250" cy="440" r="6" fill="#32c96a"/><circle cx="270" cy="440" r="6" fill="#32c96a"/><circle cx="290" cy="440" r="6" fill="#2b2f36"/>
      ${tx(470, 330, 1)}${tx(570, 345, 0.9)}
      <rect x="250" y="190" width="140" height="100" rx="20" fill="${k.mat('graphite')}"/>
      <rect x="262" y="202" width="116" height="62" rx="10" fill="#07080b"/>
      <rect x="266" y="206" width="108" height="54" rx="8" fill="${k.linear([[0, '#1f2a55'], [1, '#3155f5']])}"/>
      <text x="320" y="240" font-family="Arial, sans-serif" font-size="18" font-weight="700" text-anchor="middle" fill="#fff">TX1 TX2</text>
    `);
  }
  return k.svg(`
    ${k.shadow(400, FLOOR, 260, 18)}
    ${tx(170, 360, 1.05, 'TX')}${tx(320, 330, 1.2, 'RX')}${tx(500, 365, 1.0, 'TX')}
    <path d="M 300 470 C 340 520 420 520 460 470" stroke="#1a1d21" stroke-width="5" fill="none" opacity="0.4"/>
    <ellipse cx="240" cy="330" rx="54" ry="46" fill="${k.radial([[0, '#5d636d'], [0.7, '#33373e'], [1, '#202328']], { cx: 0.4, cy: 0.35 })}"/>
    ${Array.from({ length: 40 }, (_, i) => `<path d="M ${200 + (i % 10) * 9} ${296 + Math.floor(i / 10) * 18} q 3 6 0 12" stroke="#737a85" stroke-width="1.4" fill="none" opacity="0.5"/>`).join('')}
  `);
}

/* ------------------------------------------------------------ Podcast mic on stand */
function podcastMic(name) {
  const k = createCanvas(name);
  const mesh = k.id('m');
  return k.svg(`
    <defs><pattern id="${mesh}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#30343b"/><rect width="3.5" height="3.5" fill="#1a1d22"/></pattern></defs>
    ${k.shadow(400, FLOOR, 140, 14)}
    <ellipse cx="400" cy="495" rx="120" ry="18" fill="${k.mat('black', 'v')}"/>
    <rect x="388" y="400" width="24" height="96" rx="8" fill="${k.mat('graphite', 'h')}"/>
    <path d="M 312 250 L 312 360 Q 312 400 352 400 L 448 400 Q 488 400 488 360 L 488 250" fill="none" stroke="${k.mat('black', 'h')}" stroke-width="18"/>
    <circle cx="312" cy="300" r="20" fill="${k.mat('graphite')}"/><circle cx="488" cy="300" r="20" fill="${k.mat('graphite')}"/>
    <rect x="334" y="90" width="132" height="290" rx="54" fill="${k.mat('black', 'h')}"/>
    <rect x="334" y="90" width="132" height="150" rx="54" fill="url(#${mesh})"/>
    <rect x="334" y="90" width="132" height="150" rx="54" fill="${k.linear([[0, '#fff', 0.22], [0.5, '#fff', 0], [1, '#000', 0.25]], { x1: 0, y1: 0, x2: 1, y2: 0 })}"/>
    <rect x="334" y="232" width="132" height="14" fill="#c2c7cf"/>
    ${k.sheen(334, 240, 132, 140, 40, 0.18)}
    <rect x="374" y="270" width="52" height="40" rx="10" fill="#0b0d10"/>
    ${Array.from({ length: 5 }, (_, i) => `<rect x="${381 + i * 8}" y="${296 - i * 4}" width="5" height="${6 + i * 4}" rx="2" fill="${i < 3 ? '#32c96a' : '#ffb020'}"/>`).join('')}
  `);
}

/* ------------------------------------------------------------ Audio interface */
function audioInterface(name) {
  const k = createCanvas(name);
  const red = k.mat(['#e2443a', '#c3281f', '#8f1a14']);
  const combo = (cx) => `
    <circle cx="${cx}" cy="330" r="38" fill="${k.mat('black')}"/>
    <circle cx="${cx}" cy="330" r="30" fill="#0b0d10"/>
    <circle cx="${cx}" cy="330" r="11" fill="#2a2e35"/>
    <circle cx="${cx - 14}" cy="316" r="4" fill="#3a3f47"/><circle cx="${cx + 14}" cy="316" r="4" fill="#3a3f47"/><circle cx="${cx}" cy="350" r="4" fill="#3a3f47"/>`;
  const knob = (cx, cy, r, halo) => `
    ${halo ? `<circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="none" stroke="${halo}" stroke-width="4" stroke-dasharray="${r * 3} ${r * 4}" transform="rotate(130 ${cx} ${cy})"/>` : ''}
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${k.mat('black')}"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.75}" fill="${k.radial([[0, '#4a4f58'], [1, '#16191d']], { cx: 0.35, cy: 0.3, r: 0.8 })}"/>
    <rect x="${cx - 1.5}" y="${cy - r * 0.7}" width="3" height="${r * 0.4}" rx="1.5" fill="#d0d5dd"/>`;
  return k.svg(`
    ${k.shadow(400, FLOOR, 270, 18)}
    <path d="M 140 260 L 660 260 L 640 230 L 160 230 Z" fill="${k.mat(['#ee6a5f', '#d33a30', '#a8221a'], 'v')}"/>
    <rect x="130" y="258" width="540" height="170" rx="18" fill="${red}"/>
    ${k.sheen(130, 258, 540, 170, 18, 0.3)}
    ${combo(200)}${combo(300)}
    ${knob(390, 320, 26, '#32c96a')}${knob(460, 320, 26, '#32c96a')}
    ${knob(560, 330, 40)}
    <circle cx="630" cy="380" r="12" fill="#0b0d10"/>
    <rect x="370" y="370" width="110" height="18" rx="5" fill="#000" opacity="0.18"/>
    <circle cx="384" cy="379" r="4" fill="#fff" opacity="0.6"/><circle cx="404" cy="379" r="4" fill="#fff" opacity="0.6"/><circle cx="424" cy="379" r="4" fill="#32c96a"/>
    <rect x="130" y="414" width="540" height="14" rx="7" fill="#000" opacity="0.18"/>
  `);
}

/* ------------------------------------------------------------ Headphones */
function headphones(name, { finish = 'silver', accent = null, angular = false } = {}) {
  const k = createCanvas(name);
  const shell = k.mat(finish);
  const pad = k.mat(finish === 'silver' ? ['#e6e2db', '#c9c4bb', '#a39e95'] : ['#3a3e45', '#22252a', '#111316']);
  const cup = (cx, flip) => `
    <ellipse cx="${cx + (flip ? -8 : 8)}" cy="372" rx="78" ry="104" fill="#000" opacity="0.2" filter="${k.blur(8)}"/>
    ${angular ? `<rect x="${cx - 74}" y="262" width="148" height="196" rx="64" fill="${shell}"/>` : `<ellipse cx="${cx}" cy="362" rx="80" ry="104" fill="${shell}"/>`}
    <ellipse cx="${cx + (flip ? 20 : -20)}" cy="362" rx="56" ry="84" fill="${pad}"/>
    ${angular ? `<circle cx="${cx}" cy="360" r="40" fill="none" stroke="${accent ?? '#b8bdc5'}" stroke-width="6"/>` : ''}
    <ellipse cx="${cx - 28}" cy="300" rx="22" ry="40" fill="#fff" opacity="0.25" transform="rotate(-18 ${cx - 28} 300)"/>`;
  return k.svg(`
    ${k.shadow(400, FLOOR, 240, 18)}
    <path d="M 238 330 C 210 120, 590 120, 562 330" fill="none" stroke="${shell}" stroke-width="34" stroke-linecap="round"/>
    <path d="M 246 300 C 230 150, 570 150, 554 300" fill="none" stroke="${pad}" stroke-width="18" stroke-linecap="round" opacity="0.9"/>
    <path d="M 250 260 C 270 160, 360 140, 400 140" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="5" stroke-linecap="round"/>
    <rect x="226" y="250" width="26" height="70" rx="10" fill="${k.mat(finish === 'silver' ? 'space' : 'graphite', 'h')}"/>
    <rect x="548" y="250" width="26" height="70" rx="10" fill="${k.mat(finish === 'silver' ? 'space' : 'graphite', 'h')}"/>
    ${cup(250, false)}${cup(550, true)}
  `);
}

/* ------------------------------------------------------------ Zoom H6 */
function recorder(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 130, 14)}
    <rect x="300" y="250" width="200" height="255" rx="28" fill="${k.mat('black')}"/>
    ${k.sheen(300, 250, 200, 255, 28, 0.25)}
    <rect x="322" y="276" width="156" height="96" rx="10" fill="#05060a"/>
    <rect x="328" y="282" width="144" height="84" rx="6" fill="${k.linear([[0, '#0f2147'], [1, '#14315f']])}"/>
    ${Array.from({ length: 6 }, (_, i) => `<rect x="${340 + i * 22}" y="${300 + (i % 3) * 6}" width="12" height="${50 - (i % 3) * 6}" rx="3" fill="${i < 2 ? '#ff5a4e' : '#4fd18b'}"/>`).join('')}
    ${Array.from({ length: 6 }, (_, i) => `<circle cx="${334 + i * 26.5}" cy="400" r="9" fill="#2a2e35"/><circle cx="${334 + i * 26.5}" cy="400" r="4" fill="${i < 4 ? '#c93b2f' : '#32c96a'}" opacity="0.9"/>`).join('')}
    <rect x="360" y="430" width="80" height="44" rx="12" fill="${k.mat('graphite')}"/>
    <rect x="352" y="210" width="96" height="48" rx="12" fill="${k.mat('graphite')}"/>
    <g transform="rotate(-38 360 160)"><rect x="330" y="70" width="58" height="150" rx="29" fill="${k.mat('graphite', 'h')}"/><rect x="330" y="70" width="58" height="70" rx="29" fill="#1a1d22"/>${Array.from({ length: 6 }, (_, i) => `<path d="M 336 ${82 + i * 9} H 382" stroke="#4a4f58" stroke-width="2"/>`).join('')}</g>
    <g transform="rotate(38 440 160)"><rect x="412" y="70" width="58" height="150" rx="29" fill="${k.mat('graphite', 'h')}"/><rect x="412" y="70" width="58" height="70" rx="29" fill="#1a1d22"/>${Array.from({ length: 6 }, (_, i) => `<path d="M 418 ${82 + i * 9} H 464" stroke="#4a4f58" stroke-width="2"/>`).join('')}</g>
  `);
}

/* ------------------------------------------------------------ VR headsets */
function headset(name, { finish = 'white', sensors = 'pills', strap = '#3b3f46' } = {}) {
  const k = createCanvas(name);
  const shell = k.mat(finish === 'white' ? ['#ffffff', '#eef0f4', '#c8ced8'] : 'black');
  const face = finish === 'white' ? k.linear([[0, '#f7f8fa'], [1, '#d9dde5']]) : k.linear([[0, '#2e333b'], [1, '#101215']]);
  const sensorEls =
    sensors === 'pills'
      ? [270, 400, 530].map((x) => `<rect x="${x - 26}" y="296" width="52" height="96" rx="26" fill="#0c0e12"/><ellipse cx="${x - 6}" cy="318" rx="8" ry="14" fill="#fff" opacity="0.18"/>`).join('')
      : sensors === 'triangles'
        ? [[300, 300], [300, 380], [500, 300], [500, 380], [400, 330], [400, 390]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#0c0e12"/><circle cx="${x - 4}" cy="${y - 4}" r="4" fill="#fff" opacity="0.25"/>`).join('')
        : [[285, 330], [515, 330], [340, 300], [460, 300]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16" fill="#000"/><circle cx="${x}" cy="${y}" r="7" fill="#1d2a55"/><circle cx="${x - 4}" cy="${y - 4}" r="3" fill="#fff" opacity="0.5"/>`).join('');
  return k.svg(`
    ${k.shadow(400, FLOOR, 250, 18)}
    <path d="M 150 330 C 120 200, 680 200, 650 330" fill="none" stroke="${strap}" stroke-width="30" stroke-linecap="round" opacity="0.95"/>
    <path d="M 160 300 C 150 220, 640 220, 640 300" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="6"/>
    <path d="M 180 270 Q 180 230 230 228 L 570 228 Q 620 230 620 270 L 626 400 Q 624 448 572 452 L 470 456 Q 440 456 425 430 Q 400 400 375 430 Q 360 456 330 456 L 228 452 Q 176 448 174 400 Z" fill="${shell}"/>
    <path d="M 196 280 Q 198 248 236 246 L 564 246 Q 602 248 604 280 L 608 392 Q 606 432 566 434 L 474 436 Q 452 436 440 416 Q 400 372 360 416 Q 348 436 326 436 L 234 434 Q 194 432 192 392 Z" fill="${face}"/>
    ${sensorEls}
    <path d="M 200 270 Q 210 240 260 238 L 450 238" stroke="#fff" stroke-width="5" stroke-opacity="${finish === 'white' ? 0.9 : 0.15}" fill="none" stroke-linecap="round"/>
    <rect x="560" y="250" width="30" height="8" rx="4" fill="${finish === 'white' ? '#c8ced8' : '#3b3f46'}"/>
  `);
}

/* ------------------------------------------------------------ Dev boards (isometric) */
function board(name, { pcb = '#1f7a3a', kind = 'pi' } = {}) {
  const k = createCanvas(name);
  const top = k.mat([shade(pcb, 30), pcb, shade(pcb, -25)]);
  const gold = k.mat(['#ffe08a', '#d4a637', '#9c7417']);
  const metal = k.mat('silver');
  const pins = (x, y, n, rows = 2) =>
    Array.from({ length: n * rows }, (_, i) => `<rect x="${x + (i % n) * 9}" y="${y + Math.floor(i / n) * 9}" width="5" height="5" fill="${gold}"/>`).join('');
  let comps;
  if (kind === 'pi') {
    comps = `
      <rect x="20" y="14" width="190" height="20" rx="3" fill="#121418"/>${pins(26, 18, 20, 2).replace(/height="5"/g, 'height="4"')}
      <rect x="70" y="80" width="64" height="64" rx="4" fill="${k.mat('graphite')}"/><rect x="78" y="88" width="48" height="48" rx="3" fill="#9aa0aa" opacity="0.4"/>
      <rect x="150" y="88" width="44" height="38" rx="3" fill="#1a1d22"/>
      <rect x="260" y="20" width="58" height="52" rx="4" fill="${metal}"/><rect x="266" y="30" width="46" height="10" fill="#22252a"/>
      <rect x="260" y="84" width="58" height="52" rx="4" fill="${metal}"/><rect x="266" y="94" width="46" height="10" fill="#22252a"/>
      <rect x="260" y="148" width="58" height="56" rx="4" fill="${metal}"/><rect x="270" y="158" width="38" height="30" rx="2" fill="#2b2f36"/>
      <rect x="40" y="196" width="30" height="16" rx="3" fill="${metal}"/><rect x="90" y="196" width="26" height="16" rx="3" fill="${metal}"/><rect x="130" y="196" width="26" height="16" rx="3" fill="${metal}"/>
      <rect x="20" y="120" width="36" height="46" rx="3" fill="#f2f2f2"/>
      <circle cx="12" cy="12" r="6" fill="#d9c27a"/><circle cx="12" cy="212" r="6" fill="#d9c27a"/><circle cx="240" cy="12" r="6" fill="#d9c27a"/><circle cx="240" cy="212" r="6" fill="#d9c27a"/>`;
  } else if (kind === 'arduino') {
    comps = `
      <rect x="40" y="14" width="200" height="16" rx="2" fill="#121418"/><rect x="90" y="194" width="170" height="16" rx="2" fill="#121418"/>
      ${Array.from({ length: 22 }, (_, i) => `<rect x="${44 + i * 9}" y="18" width="5" height="8" fill="#3a3f47"/>`).join('')}
      <rect x="-10" y="40" width="46" height="40" rx="4" fill="${metal}"/><rect x="-6" y="140" width="56" height="50" rx="6" fill="#15171b"/>
      <rect x="120" y="70" width="140" height="94" rx="6" fill="#0d1117"/>
      ${Array.from({ length: 96 }, (_, i) => `<circle cx="${130 + (i % 12) * 11}" cy="${80 + Math.floor(i / 12) * 10.5}" r="2.6" fill="${[5, 6, 17, 18, 19, 20, 28, 33, 40, 45, 52, 57, 65, 66, 67, 68].includes(i) ? '#ff4a3d' : '#3a1513'}"/>`).join('')}
      <rect x="60" y="100" width="44" height="44" rx="3" fill="${k.mat('graphite')}"/>
      <rect x="278" y="100" width="18" height="18" rx="2" fill="#fff" opacity="0.8"/>`;
  } else {
    comps = [0, 1, 2]
      .map(
        (i) => `
      <g transform="translate(${18 + i * 108} 20)">
        <rect x="0" y="0" width="88" height="182" rx="6" fill="#16191e"/>
        <rect x="14" y="12" width="60" height="70" rx="3" fill="${metal}"/><rect x="18" y="16" width="52" height="40" rx="2" fill="#c9ced6"/>
        <path d="M 22 22 h 44 v 6 h -40 v 6 h 40 v 6 h -40" stroke="#9aa0aa" stroke-width="2" fill="none"/>
        ${Array.from({ length: 18 }, (_, j) => `<rect x="2" y="${92 + j * 4.8}" width="5" height="3" fill="${gold}"/><rect x="81" y="${92 + j * 4.8}" width="5" height="3" fill="${gold}"/>`).join('')}
        <rect x="30" y="164" width="28" height="16" rx="3" fill="${metal}"/>
        <circle cx="24" cy="110" r="4" fill="#ff4a3d"/><circle cx="64" cy="110" r="4" fill="#32c96a"/>
      </g>`,
      )
      .join('');
  }
  const thickness = `<rect x="0" y="8" width="320" height="224" rx="14" fill="${shade(pcb, -45)}"/>`;
  return k.svg(`
    ${k.shadow(400, 470, 270, 26, 0.9)}
    <g transform="translate(400 340) scale(1 0.62) rotate(-24) translate(-160 -112)">
      ${kind === 'esp' ? '' : thickness}
      ${kind === 'esp' ? '' : `<rect x="0" y="0" width="320" height="224" rx="14" fill="${top}"/>`}
      ${kind === 'esp' ? '' : `<rect x="0" y="0" width="320" height="224" rx="14" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2"/>`}
      ${kind !== 'esp' ? Array.from({ length: 7 }, (_, i) => `<path d="M ${20 + i * 30} 60 q 20 40 60 50 t 80 40" stroke="#fff" stroke-opacity="0.07" stroke-width="2" fill="none"/>`).join('') : ''}
      ${comps}
    </g>
  `);
}
function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c + (pct / 100) * (pct > 0 ? 255 - c : c))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/* ------------------------------------------------------------ Sensor kit box */
function sensorBox(name) {
  const k = createCanvas(name);
  const colours = ['#3155f5', '#1f7a3a', '#c93b2f', '#f5b400', '#1f9bd1', '#7a3dff', '#101828', '#e86a1c'];
  const cells = [];
  for (let r = 0; r < 4; r += 1)
    for (let c = 0; c < 6; c += 1) {
      const col = colours[(r * 6 + c * 5) % colours.length];
      cells.push(`<rect x="${12 + c * 50}" y="${12 + r * 50}" width="44" height="44" rx="4" fill="#ffffff" opacity="0.4"/><rect x="${18 + c * 50}" y="${20 + r * 50}" width="32" height="26" rx="3" fill="${col}"/><circle cx="${34 + c * 50}" cy="${33 + r * 50}" r="5" fill="#fff" opacity="0.5"/>`);
    }
  return k.svg(`
    ${k.shadow(400, 470, 270, 26, 0.9)}
    <g transform="translate(400 340) scale(1 0.62) rotate(-24) translate(-160 -112)">
      <rect x="0" y="14" width="320" height="224" rx="12" fill="#b9c2d0" opacity="0.7"/>
      <rect x="0" y="0" width="320" height="224" rx="12" fill="#e9eef5"/>
      ${cells.join('')}
      <rect x="0" y="0" width="320" height="224" rx="12" fill="${k.linear([[0, '#fff', 0.55], [0.4, '#fff', 0.05], [1, '#fff', 0.2]], { x1: 0, y1: 0, x2: 1, y2: 1 })}"/>
      <rect x="0" y="0" width="320" height="224" rx="12" fill="none" stroke="#9aa6b8" stroke-width="3"/>
    </g>
  `);
}

/* ------------------------------------------------------------ Multimeter */
function multimeter(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 150, 16)}
    <path d="M 470 470 C 560 520, 640 460, 650 380" stroke="#c62828" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M 470 480 C 580 540, 680 500, 700 420" stroke="#1a1d22" stroke-width="7" fill="none" stroke-linecap="round"/>
    <rect x="642" y="300" width="16" height="84" rx="6" fill="#c62828"/><rect x="692" y="340" width="16" height="84" rx="6" fill="#1a1d22"/>
    <rect x="300" y="120" width="200" height="380" rx="36" fill="${k.mat(['#ffd447', '#f2b705', '#b98600'])}"/>
    <rect x="320" y="140" width="160" height="340" rx="22" fill="${k.mat(['#5b616b', '#3b4048', '#24272c'])}"/>
    <rect x="336" y="160" width="128" height="74" rx="8" fill="#a7b49a"/>
    <text x="450" y="214" font-family="'Courier New', monospace" font-size="42" font-weight="700" text-anchor="end" fill="#1d2418">4.98</text>
    <circle cx="400" cy="322" r="56" fill="${k.mat('black')}"/>
    <circle cx="400" cy="322" r="40" fill="${k.radial([[0, '#5a6069'], [1, '#1c1f24']], { cx: 0.35, cy: 0.3, r: 0.8 })}"/>
    <rect x="394" y="270" width="12" height="40" rx="5" fill="#f2b705"/>
    ${Array.from({ length: 9 }, (_, i) => { const a = (-140 + i * 35) * Math.PI / 180; return `<circle cx="${400 + Math.cos(a) * 66}" cy="${322 + Math.sin(a) * 66}" r="3" fill="#d0d5dd"/>`; }).join('')}
    <circle cx="350" cy="430" r="14" fill="#0b0d10"/><circle cx="400" cy="430" r="14" fill="#0b0d10"/><circle cx="450" cy="430" r="14" fill="#c62828"/>
  `);
}

/* ------------------------------------------------------------ Projector */
function projector(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 250, 18)}
    <path d="M 170 300 L 610 300 L 650 262 L 210 262 Z" fill="${k.mat(['#ffffff', '#eef0f3', '#d7dbe2'], 'v')}"/>
    <rect x="160" y="298" width="460" height="190" rx="26" fill="${k.mat('white')}"/>
    ${k.sheen(160, 298, 460, 190, 26, 0.5)}
    <path d="M 620 300 L 650 262 L 650 448 L 620 486 Z" fill="#c9ced6"/>
    <rect x="180" y="318" width="420" height="150" rx="16" fill="${k.mat(['#7a5a3a', '#4e3824', '#2e2116'])}"/>
    ${Array.from({ length: 11 }, (_, i) => `<rect x="${404 + i * 16}" y="338" width="6" height="110" rx="3" fill="#000" opacity="0.28"/>`).join('')}
    <circle cx="290" cy="393" r="62" fill="${k.mat('black')}"/>
    ${k.lens(290, 393, 52)}
    <ellipse cx="420" cy="276" rx="70" ry="8" fill="#000" opacity="0.06"/>
    <rect x="560" y="270" width="36" height="10" rx="5" fill="#2b2f36" opacity="0.5"/>
  `);
}

/* ------------------------------------------------------------ PA speaker */
function paSpeaker(name) {
  const k = createCanvas(name);
  const grill = k.id('gr');
  return k.svg(`
    <defs><pattern id="${grill}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#1d2025"/><circle cx="5" cy="5" r="2.6" fill="#07080a"/></pattern></defs>
    ${k.shadow(400, FLOOR, 170, 16)}
    <rect x="280" y="90" width="240" height="415" rx="34" fill="${k.mat('black')}"/>
    <rect x="296" y="62" width="208" height="56" rx="20" fill="none" stroke="${k.mat('graphite', 'v')}" stroke-width="18"/>
    <rect x="300" y="120" width="200" height="300" rx="16" fill="url(#${grill})"/>
    <rect x="300" y="120" width="200" height="300" rx="16" fill="${k.linear([[0, '#fff', 0.14], [0.6, '#fff', 0]], { x1: 0, y1: 0, x2: 1, y2: 1 })}"/>
    <rect x="374" y="396" width="52" height="14" rx="3" fill="#ff6a00"/>
    <rect x="300" y="436" width="200" height="54" rx="10" fill="#15171b"/>
    ${[324, 364, 404, 444].map((x) => `<circle cx="${x}" cy="463" r="11" fill="${k.mat('graphite')}"/><rect x="${x - 1.5}" y="453" width="3" height="8" fill="#ff6a00"/>`).join('')}
    <circle cx="482" cy="463" r="6" fill="#3155f5"/>
    ${k.sheen(280, 90, 240, 415, 34, 0.18)}
  `);
}

/* ------------------------------------------------------------ Handheld wireless mic */
function handheldMic(name) {
  const k = createCanvas(name);
  const mesh = k.id('mesh');
  return k.svg(`
    <defs><pattern id="${mesh}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#c6ccd4"/><rect width="4" height="4" fill="#7c838e"/></pattern></defs>
    ${k.shadow(400, FLOOR, 240, 16)}
    <rect x="470" y="380" width="200" height="110" rx="16" fill="${k.mat('black')}"/>
    <rect x="486" y="400" width="80" height="26" rx="5" fill="#0b2a50"/><text x="526" y="419" font-family="Arial" font-size="15" font-weight="700" text-anchor="middle" fill="#7ec3ff">H9</text>
    <circle cx="630" cy="440" r="16" fill="${k.mat('graphite')}"/>
    <path d="M 640 380 L 660 250" stroke="#22252a" stroke-width="7" stroke-linecap="round"/>
    <g transform="rotate(-28 340 330)">
      <path d="M 300 330 L 330 330 L 360 560 Q 345 575 330 575 L 330 575 Q 315 575 300 560 Z" fill="none"/>
      <path d="M 285 320 L 395 320 L 370 560 Q 340 580 310 560 Z" fill="${k.mat('black', 'h')}"/>
      <path d="M 285 320 L 395 320 L 390 360 L 290 360 Z" fill="${k.mat('graphite', 'h')}"/>
      <rect x="318" y="440" width="44" height="20" rx="5" fill="#0b0d10"/><circle cx="330" cy="450" r="4" fill="#32c96a"/>
      <circle cx="340" cy="262" r="76" fill="url(#${mesh})"/>
      <circle cx="340" cy="262" r="76" fill="${k.radial([[0, '#fff', 0.5], [0.5, '#fff', 0.05], [1, '#000', 0.35]], { cx: 0.35, cy: 0.3, r: 0.75 })}"/>
      <rect x="276" y="318" width="128" height="12" rx="6" fill="${k.mat('silver', 'h')}"/>
    </g>
  `);
}

/* ------------------------------------------------------------ Presenter */
function presenter(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, 440, 220, 14)}
    <g transform="rotate(-20 400 380)">
      <rect x="200" y="350" width="400" height="76" rx="38" fill="${k.mat(['#7c8594', '#4e5664', '#2e343e'])}"/>
      <rect x="200" y="350" width="400" height="76" rx="38" fill="${k.linear([[0, '#fff', 0.35], [0.5, '#fff', 0]])}"/>
      <circle cx="270" cy="388" r="24" fill="${k.mat('black')}"/>
      <circle cx="270" cy="388" r="9" fill="#3155f5" opacity="0.9"/>
      <rect x="320" y="372" width="56" height="32" rx="16" fill="${k.mat('black')}"/>
      <rect x="392" y="372" width="56" height="32" rx="16" fill="${k.mat('black')}"/>
      <rect x="560" y="378" width="40" height="20" rx="6" fill="#1a1d22"/>
    </g>
    <rect x="520" y="300" width="70" height="28" rx="6" fill="${k.mat('graphite')}" transform="rotate(-20 555 314)"/>
  `);
}

/* ------------------------------------------------------------ Projector screen */
function screen(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 200, 12, 0.6)}
    <path d="M 400 440 L 300 505 M 400 440 L 500 505 M 400 440 L 404 508" stroke="#22252a" stroke-width="7" stroke-linecap="round"/>
    <rect x="394" y="120" width="12" height="330" rx="4" fill="${k.mat('graphite', 'h')}"/>
    <rect x="150" y="100" width="500" height="290" rx="6" fill="#16191d"/>
    <rect x="160" y="110" width="480" height="270" fill="${k.linear([[0, '#ffffff'], [1, '#e9ecf1']], { x1: 0, y1: 0, x2: 1, y2: 1 })}"/>
    <rect x="160" y="110" width="480" height="270" fill="${k.radial([[0, '#3155f5', 0.16], [1, '#3155f5', 0]], { cx: 0.5, cy: 0.5, r: 0.6 })}"/>
    <rect x="140" y="88" width="520" height="18" rx="8" fill="${k.mat('black', 'v')}"/>
    <rect x="150" y="386" width="500" height="14" rx="6" fill="${k.mat('graphite', 'v')}"/>
  `);
}

/* ------------------------------------------------------------ Pen tablet */
function penTablet(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, 470, 300, 24, 0.9)}
    <g transform="translate(400 340) scale(1 0.6) rotate(-18) translate(-210 -140)">
      <rect x="0" y="12" width="420" height="280" rx="22" fill="#08090b"/>
      <rect x="0" y="0" width="420" height="280" rx="22" fill="${k.mat('black')}"/>
      <rect x="100" y="22" width="300" height="236" rx="8" fill="#16181c"/>
      <rect x="100" y="22" width="300" height="236" rx="8" fill="${k.linear([[0, '#fff', 0.1], [1, '#fff', 0]], { x1: 0, y1: 0, x2: 1, y2: 1 })}"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="24" y="${40 + i * 34}" width="52" height="24" rx="6" fill="#26292f"/>`).join('')}
      <circle cx="50" cy="210" r="24" fill="#26292f"/><circle cx="50" cy="210" r="12" fill="#16181c"/>
      ${[0, 1, 2, 3].map((i) => `<path d="M 100 ${22} m ${70 + i * 70} 0 v 6" stroke="#3a3e45" stroke-width="2"/>`).join('')}
    </g>
    <g transform="rotate(32 470 300)">
      <rect x="300" y="282" width="320" height="24" rx="12" fill="${k.mat('black', 'v')}"/>
      <rect x="360" y="282" width="60" height="24" fill="#3a3e45"/>
      <path d="M 620 286 L 660 294 L 620 302 Z" fill="#7c838e"/>
      <rect x="300" y="282" width="320" height="8" rx="4" fill="#fff" opacity="0.12"/>
    </g>
  `);
}

/* ------------------------------------------------------------ iPad */
function ipad(name) {
  const k = createCanvas(name);
  const art = k.linear([[0, '#ffe477'], [0.5, '#ff9a6b'], [1, '#3155f5']], { x1: 0, y1: 0, x2: 1, y2: 1 });
  return k.svg(`
    ${k.shadow(380, FLOOR, 200, 18)}
    <rect x="216" y="70" width="330" height="432" rx="34" fill="${k.mat('space')}"/>
    <rect x="226" y="80" width="310" height="412" rx="26" fill="#05060a"/>
    <rect x="238" y="92" width="286" height="388" rx="16" fill="#fbf8f2"/>
    <circle cx="381" cy="250" r="96" fill="${art}"/>
    <path d="M 290 400 C 330 330, 400 430, 470 350" stroke="#101828" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="M 300 160 l 30 0 M 300 176 l 60 0" stroke="#101828" stroke-width="6" stroke-linecap="round" opacity="0.5"/>
    <rect x="252" y="104" width="34" height="140" rx="10" fill="#fff" stroke="#e4e7ec"/>
    ${['#101828', '#3155f5', '#ffe477', '#ff7a59'].map((c, i) => `<circle cx="269" cy="${126 + i * 30}" r="9" fill="${c}"/>`).join('')}
    <path d="M 238 92 L 360 92 L 238 300 Z" fill="#fff" opacity="0.08"/>
    <g transform="rotate(-14 610 300)">
      <rect x="590" y="90" width="20" height="400" rx="10" fill="${k.mat('white', 'h')}"/>
      <path d="M 590 490 L 600 530 L 610 490 Z" fill="#d5dae2"/>
      <rect x="590" y="90" width="20" height="10" rx="5" fill="#c8ced8"/>
    </g>
  `);
}

/* ------------------------------------------------------------ 3D printer */
function printer(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 240, 18)}
    <rect x="200" y="430" width="400" height="70" rx="18" fill="${k.mat(['#f6f7f9', '#dfe3e8', '#b9c0ca'])}"/>
    <rect x="220" y="444" width="120" height="40" rx="8" fill="#16191d"/><rect x="228" y="452" width="104" height="24" rx="5" fill="#2b5cff" opacity="0.6"/>
    <rect x="360" y="404" width="220" height="30" rx="6" fill="#1d2025"/>
    <rect x="368" y="398" width="204" height="10" rx="3" fill="#7b8a99"/>
    <path d="M 420 398 L 430 350 L 490 350 L 500 398 Z" fill="#3155f5" opacity="0.92"/>
    <path d="M 430 362 L 490 362 M 428 374 L 492 374 M 426 386 L 494 386" stroke="#fff" stroke-opacity="0.25" stroke-width="2"/>
    <rect x="226" y="110" width="34" height="330" rx="8" fill="${k.mat('silver', 'h')}"/>
    <rect x="232" y="116" width="10" height="320" rx="4" fill="#fff" opacity="0.4"/>
    <rect x="250" y="236" width="300" height="20" rx="8" fill="${k.mat('silver', 'v')}"/>
    <rect x="440" y="214" width="72" height="86" rx="12" fill="${k.mat(['#ffffff', '#eceff3', '#c9ced6'])}"/>
    <rect x="452" y="226" width="48" height="10" rx="5" fill="#32c96a"/>
    <path d="M 470 300 L 482 300 L 476 314 Z" fill="#c9a35c"/>
    <path d="M 244 110 Q 300 60 360 90" stroke="#3155f5" stroke-width="3" fill="none"/>
    <circle cx="400" cy="100" r="60" fill="${k.mat(['#6a86ff', '#3155f5', '#1c35ad'])}"/>
    <circle cx="400" cy="100" r="22" fill="#e9eef8"/><circle cx="400" cy="100" r="8" fill="#9aa6b8"/>
    <rect x="390" y="150" width="20" height="40" rx="4" fill="#3a3f47"/>
  `);
}

/* ------------------------------------------------------------ Network gear */
function rackBox(name, { kind = 'switch' } = {}) {
  const k = createCanvas(name);
  const ports = [];
  const n = kind === 'switch' ? 8 : 4;
  const start = kind === 'switch' ? 300 : 360;
  for (let i = 0; i < n; i += 1) {
    const x = start + i * 34;
    ports.push(`<rect x="${x}" y="342" width="28" height="24" rx="3" fill="#0b0d10"/><rect x="${x + 6}" y="358" width="16" height="8" fill="#1d2025"/><circle cx="${x + 6}" cy="${336}" r="2.6" fill="${i % 3 === 2 ? '#ffb020' : '#32c96a'}"/>`);
  }
  if (kind === 'switch') ports.push(`<rect x="580" y="342" width="34" height="24" rx="3" fill="#0b0d10"/><rect x="620" y="342" width="34" height="24" rx="3" fill="#0b0d10"/>`);
  if (kind === 'router') ports.push(`<rect x="520" y="342" width="34" height="24" rx="3" fill="#0b0d10"/><rect x="580" y="340" width="60" height="28" rx="4" fill="#0b2a50"/><circle cx="600" cy="354" r="3" fill="#7ec3ff"/><circle cx="614" cy="354" r="3" fill="#7ec3ff"/>`);
  const face = kind === 'switch' ? k.mat(['#f5f7fa', '#dfe3e9', '#bfc6d0'], 'v') : k.mat(['#3e4c63', '#2a3446', '#1a2130'], 'v');
  return k.svg(`
    ${k.shadow(400, 440, 300, 20)}
    <path d="M 120 310 L 640 310 L 700 260 L 180 260 Z" fill="${kind === 'switch' ? k.mat(['#ffffff', '#eef0f4', '#d7dce4'], 'v') : k.mat(['#56657e', '#3b475c', '#2a3446'], 'v')}"/>
    <path d="M 640 310 L 700 260 L 700 360 L 640 410 Z" fill="${kind === 'switch' ? '#aab2bf' : '#151b27'}"/>
    <rect x="120" y="308" width="520" height="102" rx="8" fill="${face}"/>
    ${k.sheen(120, 308, 520, 102, 8, 0.35)}
    <rect x="140" y="330" width="${kind === 'switch' ? 130 : 190}" height="48" rx="6" fill="${kind === 'switch' ? '#e8ebf0' : '#202836'}"/>
    ${Array.from({ length: 4 }, (_, i) => `<rect x="${150 + i * 10}" y="342" width="4" height="24" rx="2" fill="#0b0d10" opacity="0.35"/>`).join('')}
    <circle cx="232" cy="354" r="5" fill="#32c96a"/>
    ${ports.join('')}
    <rect x="120" y="396" width="520" height="14" rx="6" fill="#000" opacity="0.12"/>
  `);
}

function accessPoint(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, 440, 220, 20)}
    <ellipse cx="400" cy="370" rx="220" ry="76" fill="#c9ced6"/>
    <rect x="180" y="340" width="440" height="30" fill="#d7dce4"/>
    <ellipse cx="400" cy="340" rx="220" ry="76" fill="${k.radial([[0, '#ffffff'], [0.7, '#f3f5f8'], [1, '#dfe3e9']], { cx: 0.4, cy: 0.35, r: 0.7 })}"/>
    <ellipse cx="400" cy="340" rx="44" ry="15" fill="none" stroke="#3a7bff" stroke-width="5" opacity="0.9"/>
    <ellipse cx="400" cy="340" rx="44" ry="15" fill="none" stroke="#7ec3ff" stroke-width="12" opacity="0.25" filter="${k.blur(4)}"/>
    <ellipse cx="330" cy="312" rx="90" ry="20" fill="#fff" opacity="0.6"/>
  `);
}

function cableTester(name) {
  const k = createCanvas(name);
  return k.svg(`
    ${k.shadow(400, FLOOR, 220, 18)}
    <rect x="520" y="340" width="110" height="150" rx="20" fill="${k.mat(['#ff9a3d', '#f26b00', '#b84f00'])}"/>
    <rect x="540" y="360" width="70" height="30" rx="4" fill="#0b0d10"/>
    <rect x="550" y="420" width="50" height="40" rx="6" fill="#16191d"/>
    <rect x="250" y="120" width="230" height="380" rx="40" fill="${k.mat(['#ff9a3d', '#f26b00', '#b84f00'])}"/>
    <rect x="270" y="140" width="190" height="340" rx="26" fill="${k.mat(['#3b4048', '#26292f', '#16191d'])}"/>
    <rect x="290" y="166" width="150" height="110" rx="8" fill="#a7c3b2"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${302 + i * 17}" y="200" width="10" height="${30 + (i % 3) * 8}" rx="2" fill="#1d2418"/>`).join('')}
    <text x="365" y="190" font-family="Arial" font-size="15" font-weight="700" text-anchor="middle" fill="#1d2418">PASS  T568B</text>
    ${[[310, 320], [365, 320], [420, 320], [337, 370], [393, 370]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" fill="#3a3f47"/><circle cx="${x}" cy="${y}" r="10" fill="#4a4f58"/>`).join('')}
    <rect x="300" y="420" width="130" height="36" rx="6" fill="#0b0d10"/>
  `);
}

export const PRODUCTS_B = {
  'mic-rode-wireless-go': () => clipMics('rode', { shape: 'square' }),
  'mic-dji-mic-2': () => clipMics('djimic', { shape: 'oval', caseOn: true }),
  'mic-shure-mv7': () => podcastMic('mv7'),
  'audio-scarlett-2i2': () => audioInterface('scarlett'),
  'headphones-sony-xm5': () => headphones('xm5', { finish: 'silver' }),
  'headphones-ath-m50x': () => headphones('m50x', { finish: 'black', angular: true, accent: '#9aa0aa' }),
  'audio-zoom-h6': () => recorder('h6'),
  'vr-meta-quest-3': () => headset('q3', { finish: 'white', sensors: 'pills' }),
  'vr-meta-quest-3s': () => headset('q3s', { finish: 'white', sensors: 'triangles', strap: '#5a606b' }),
  'vr-htc-vive': () => headset('vive', { finish: 'black', sensors: 'eyes', strap: '#22252a' }),
  'board-raspberry-pi-5': () => board('pi5', { pcb: '#1f7a3a', kind: 'pi' }),
  'board-arduino-uno': () => board('uno', { pcb: '#0e8a8a', kind: 'arduino' }),
  'board-esp32': () => board('esp', { kind: 'esp' }),
  'kit-sensor-box': () => sensorBox('sensors'),
  'tool-multimeter': () => multimeter('fluke'),
  'projector-epson': () => projector('epson'),
  'speaker-jbl-eon': () => paSpeaker('jbl'),
  'mic-shure-sm58': () => handheldMic('sm58'),
  'presenter-logitech': () => presenter('spotlight'),
  'screen-projector': () => screen('screen'),
  'tablet-wacom-intuos': () => penTablet('wacom'),
  'tablet-ipad-pro': () => ipad('ipad'),
  'printer-bambu-a1': () => printer('a1'),
  'network-cisco-switch': () => rackBox('c1000', { kind: 'switch' }),
  'network-cisco-router': () => rackBox('isr', { kind: 'router' }),
  'network-ubiquiti-ap': () => accessPoint('u6'),
  'tool-cable-tester': () => cableTester('vdv'),
};
