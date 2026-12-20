/**
 * Builds the deterministic fictional demonstration dataset relative to "today"
 * (Asia/Singapore), for local development and db:seed. Never imported by Lambda
 * runtime handlers as a fallback when DynamoDB is empty.
 */
import { addDays, enumerateDates, isWeekend, now, todayISO } from '../domain/dates.js';
import { DEFAULT_SETTINGS, HOLDING_STATUSES } from '../domain/constants.js';
import { isUnitFree } from '../domain/availability.js';
import { CAMPUSES, CATEGORIES, LOCATIONS } from './catalog.js';
import { EQUIPMENT, KITS, PROJECTS } from './equipment.js';
import { USERS } from './users.js';

function createRng(seed = 20260601) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];

const at = (iso, hh = 10, mm = 0) =>
  new Date(`${iso}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+08:00`).toISOString();

function span(start, len) {
  let d = addDays(start, len - 1);
  while (isWeekend(d) && d > start) d = addDays(d, -1);
  return d;
}

function wd(today, offset) {
  let d = addDays(today, offset);
  const step = offset < 0 ? -1 : 1;
  while (isWeekend(d)) d = addDays(d, step);
  return d;
}

const SERIAL_PREFIX = {
  Sony: 'SN', Canon: 'CN', Fujifilm: 'FJ', DJI: 'DJ', GoPro: 'GP', Manfrotto: 'MF',
  Aputure: 'AP', Insta360: 'IN', Apple: 'C02', Lenovo: 'PF', Dell: 'DX', Rode: 'RD',
  Shure: 'SH', Focusrite: 'FS', 'Audio-Technica': 'AT', Zoom: 'ZM', Meta: '2G',
  HTC: 'HT', 'Raspberry Pi': 'RP', Arduino: 'AR', Espressif: 'ES', Elegoo: 'EL',
  Fluke: 'FL', Epson: 'EP', JBL: 'JB', Logitech: 'LG', 'Elite Screens': 'ES',
  Wacom: 'WC', 'Bambu Lab': 'BL', Cisco: 'FOC', Ubiquiti: 'UB', 'Klein Tools': 'KT',
};

export function buildSeed(today = todayISO(), campusId = 'north') {
  const rand = createRng(20260601);
  const equipment = EQUIPMENT.map((e, i) => ({
    ...e,
    campusId,
    photos: [],
    archived: false,
    createdAt: at(addDays(today, -(400 - i * 7 - (e.popularity % 9) * 3))),
  }));
  equipment.find((e) => e.id === 'insta360-x4').createdAt = at(addDays(today, -6));
  equipment.find((e) => e.id === 'meta-quest-3s').createdAt = at(addDays(today, -12));

  const counters = {};
  const units = [];
  equipment.forEach((e) => {
    for (let i = 0; i < e.units; i += 1) {
      counters[e.tagPrefix] = (counters[e.tagPrefix] ?? 0) + 1;
      const tag = `${e.tagPrefix}-${String(counters[e.tagPrefix]).padStart(3, '0')}`;
      const r = rand();
      const serialBody = Math.floor(rand() * 9e7 + 1e7).toString(36).toUpperCase();
      units.push({
        id: `u-${e.id}-${i + 1}`,
        campusId,
        equipmentId: e.id,
        assetTag: tag,
        serial: `${SERIAL_PREFIX[e.brand] ?? 'XX'}${serialBody}`,
        status: 'available',
        condition: r > 0.82 ? 'fair' : r > 0.4 ? 'good' : 'excellent',
        location: e.location,
        acquired: addDays(today, -Math.floor(200 + rand() * 600)),
        inspections: [],
      });
    }
  });

  const unitOf = (eqId, n) => units.find((u) => u.id === `u-${eqId}-${n}`);
  const maint = [
    ['sony-a6400', 4, 'Sensor cleaning — dust spots reported on return'],
    ['meta-quest-3', 6, 'Cracked facial interface, replacement ordered'],
    ['macbook-air-m3', 8, 'Battery health 79% — battery service booked'],
  ];
  maint.forEach(([eqId, n, reason]) => {
    const u = unitOf(eqId, n);
    u.status = 'maintenance';
    u.condition = 'damaged';
    u.maintenance = { since: addDays(today, -3), reason };
  });

  const loans = [];
  const audit = [];
  const snapshot = { units, loans };
  const user = (id) => USERS.find((u) => u.id === id);
  const staff = USERS.find((u) => u.id === 'staff-ravi');
  const eqById = Object.fromEntries(equipment.map((e) => [e.id, e]));
  let refN = 0;
  const ref = () => {
    refN += 1;
    const alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    let x = refN * 7919 + 104729;
    for (let i = 0; i < 6; i += 1) {
      s += alpha[x % alpha.length];
      x = Math.floor(x / alpha.length) + i * 31 + refN;
    }
    return `CL-${s}`;
  };

  const PURPOSES = {
    cameras: ['Short film for Media Production module', 'Shooting a CCA promo video', 'Photography assignment — campus portraits'],
    computing: ['Final-year project development', 'Rendering coursework while my laptop is in repair', 'Hackathon weekend build'],
    audio: ['Recording interviews for documentary', 'Podcast episode for Communication Skills module', 'Voice-over for animation'],
    xr: ['Unity VR prototype for Immersive Media module', 'User testing for FYP', 'Mixed-reality museum guide prototype'],
    iot: ['Smart plant monitor for IoT module', 'Air-quality sensor node prototype', 'Embedded systems lab practice'],
    events: ['Orientation camp night screening', 'CCA showcase booth', 'Class presentation to industry panel'],
    creative: ['Concept art for game design module', 'Storyboarding for short film', 'Printing an enclosure for IoT prototype'],
    networking: ['CCNA practice outside lab hours', 'Network design assignment', 'Setting up event Wi-Fi'],
  };

  function mk({ userId, equipmentId, start, end, status, unit = null, extra = {} }) {
    const eq = eqById[equipmentId];
    const u = user(userId);
    let unitId = null;
    if (['approved', 'ready', 'on_loan', 'returned'].includes(status)) {
      const candidates = typeof unit === 'number' ? [unitOf(equipmentId, unit)] : units.filter((x) => x.equipmentId === equipmentId);
      const seedFree = (x) =>
        isUnitFree(snapshot, x.id, start, end, { today }) &&
        !loans.some((l) => l.unitId === x.id && l.status === 'returned' && start <= addDays(l.end, l.return?.lateDays ?? 0) && l.start <= end);
      const free = candidates.find((x) => x && x.status === 'available' && seedFree(x));
      if (!free) return null;
      unitId = free.id;
    }
    const created = at(addDays(start, -4), 9 + Math.floor(rand() * 8), Math.floor(rand() * 59));
    const history = [{ status: 'pending', at: created, by: u.name, note: 'Request submitted' }];
    const push = (s, ts, note, by = staff.name) => history.push({ status: s, at: ts, by, note });
    const tag = unitId ? units.find((x) => x.id === unitId).assetTag : null;
    if (['approved', 'ready', 'on_loan', 'returned'].includes(status)) push('approved', at(addDays(start, -3), 11, 20), `Allocated ${tag}`);
    if (['ready', 'on_loan', 'returned'].includes(status)) push('ready', at(addDays(start, -1), 16, 5), 'Packed and checked at the counter');
    if (['on_loan', 'returned'].includes(status)) push('on_loan', at(start, 10, 15), 'Collected · condition good');
    if (status === 'rejected') push('rejected', at(addDays(start, -3), 14, 0), extra.rejectionReason);
    if (status === 'cancelled') push('cancelled', at(addDays(start, -2), 19, 40), 'Cancelled by borrower', u.name);
    const nowMs = now().getTime();
    history.forEach((h, i) => {
      const cap = nowMs - (history.length - i) * 47 * 60000 - Math.floor(rand() * 20) * 60000;
      if (Date.parse(h.at) > cap) h.at = new Date(cap).toISOString();
    });
    const loan = {
      id: ref(),
      campusId,
      userId,
      equipmentId,
      unitId,
      start,
      end,
      status: status === 'returned' ? 'on_loan' : status,
      purpose: pick(rand, PURPOSES[eq.category]),
      project: { title: '', module: '', supervisor: '', type: '' },
      kitId: null,
      groupId: null,
      locationId: eq.location,
      createdAt: history[0].at,
      updatedAt: history[history.length - 1].at,
      history,
      staffRemark: '',
      rejectionReason: '',
      approvedBy: unitId ? staff.name : undefined,
      collection: ['on_loan', 'returned'].includes(status) ? { at: history.find((h) => h.status === 'on_loan').at, by: staff.name, condition: 'good', notes: '' } : null,
      return: null,
      extension: null,
      ...extra,
    };
    loans.push(loan);
    if (status === 'returned') {
      const late = extra.lateDays ?? 0;
      const retDay = addDays(end, late);
      loan.status = 'returned';
      loan.return = { at: at(retDay, 15, 30), by: staff.name, condition: extra.returnCondition ?? 'good', notes: '', damage: extra.damage ?? '', lateDays: late };
      history.push({ status: 'returned', at: loan.return.at, by: staff.name, note: late ? `Returned ${late} day${late > 1 ? 's' : ''} late` : 'Returned on time' });
      loan.updatedAt = loan.return.at;
    }
    history.forEach((h, i) => {
      if (i === 0) {
        audit.push({ at: h.at, campusId, userId, userName: u.name, role: 'student', action: 'Request submitted', equipmentId, unitId: null, loanId: loan.id, from: null, to: 'pending', note: '' });
      } else {
        const labels = { approved: 'Request approved', ready: 'Marked ready for collection', on_loan: 'Collection confirmed', returned: 'Return confirmed', rejected: 'Request rejected', cancelled: 'Request cancelled' };
        const isStudent = h.by === u.name;
        audit.push({ at: h.at, campusId, userId: isStudent ? userId : staff.id, userName: h.by, role: isStudent ? 'student' : 'staff', action: labels[h.status], equipmentId, unitId: loan.unitId, loanId: loan.id, from: history[i - 1].status, to: h.status, note: h.note });
      }
    });
    return loan;
  }

  mk({ userId: 'stu-felicia', equipmentId: 'macbook-air-m3', start: wd(today, -24), end: wd(today, -19), status: 'returned' });
  mk({ userId: 'stu-felicia', equipmentId: 'arduino-uno-r4', start: wd(today, -40), end: wd(today, -30), status: 'returned' });
  mk({ userId: 'stu-felicia', equipmentId: 'dji-osmo-pocket-3', start: wd(today, -56), end: wd(today, -53), status: 'returned', extra: { lateDays: 1 } });
  mk({ userId: 'stu-felicia', equipmentId: 'dji-mini-4-pro', start: wd(today, -12), end: wd(today, -11), status: 'rejected', extra: { rejectionReason: 'Drone loans need your supervisor\u2019s written approval and a CAAS-compliant flight plan. Please attach both and resubmit.' } });
  mk({ userId: 'stu-felicia', equipmentId: 'canon-r50', start: wd(today, -30), end: wd(today, -28), status: 'cancelled' });
  mk({ userId: 'stu-felicia', equipmentId: 'sony-a6400', start: wd(today, -3), end: wd(today, 2), status: 'on_loan', unit: 1, extra: { purpose: 'Short film “Kopi O Kosong” for Media Production module', project: { title: 'Kopi O Kosong', module: 'IT2165 Digital Media Production', supervisor: 'Ms Lee Hui Min', type: 'film' } } });
  const rodeStart = wd(today, 1);
  mk({ userId: 'stu-felicia', equipmentId: 'rode-wireless-go-2', start: rodeStart, end: span(rodeStart, 4), status: 'ready', unit: 1, extra: { purpose: 'Dialogue recording for short film', project: { title: 'Kopi O Kosong', module: 'IT2165 Digital Media Production', supervisor: 'Ms Lee Hui Min', type: 'film' }, staffRemark: 'Batteries charged. Windshields are in the pouch.' } });
  const questStart = wd(today, 6);
  mk({ userId: 'stu-felicia', equipmentId: 'meta-quest-3', start: questStart, end: span(questStart, 3), status: 'pending', extra: { purpose: 'User testing a VR hawker-centre ordering game for my Immersive Tech module', project: { title: 'Makan Quest', module: 'IT2153 Immersive Technologies', supervisor: 'Mr Tan Wei Jie', type: 'vr' } } });

  mk({ userId: 'stu-marcus', equipmentId: 'gopro-hero12', start: wd(today, -8), end: wd(today, -3), status: 'on_loan', unit: 1, extra: { purpose: 'Skateboarding POV footage for VFX compositing' } });
  mk({ userId: 'stu-marcus', equipmentId: 'sony-a6400', start: wd(today, 2), end: wd(today, 4), status: 'pending', extra: { purpose: 'Green-screen plate shoot for VFX project' } });
  mk({ userId: 'stu-marcus', equipmentId: 'dell-xps-15', start: wd(today, -50), end: wd(today, -46), status: 'returned', extra: { lateDays: 2 } });

  mk({ userId: 'stu-aisyah', equipmentId: 'sony-a6400', start: wd(today, -1), end: wd(today, 3), status: 'on_loan', unit: 2 });
  mk({ userId: 'stu-chloe', equipmentId: 'meta-quest-3', start: wd(today, -2), end: wd(today, 2), status: 'on_loan', unit: 1 });
  mk({ userId: 'stu-daniel', equipmentId: 'arduino-uno-r4', start: wd(today, -5), end: wd(today, 6), status: 'on_loan' });
  mk({ userId: 'stu-ethan', equipmentId: 'macbook-air-m3', start: wd(today, -4), end: wd(today, 2), status: 'on_loan', extra: { extension: { requestedEnd: wd(today, 5), reason: 'My FYP demo was moved to next Wednesday.', status: 'pending', requestedAt: at(addDays(today, -1), 21, 10), previousEnd: wd(today, 2) } } });
  mk({ userId: 'stu-arjun', equipmentId: 'cisco-catalyst-1000', start: wd(today, -3), end: wd(today, 9), status: 'on_loan' });
  mk({ userId: 'stu-priya', equipmentId: 'logitech-spotlight', start: wd(today, -2), end: today, status: 'on_loan' });
  mk({ userId: 'stu-ethan', equipmentId: 'zoom-h6', start: wd(today, -7), end: wd(today, -1), status: 'on_loan', extra: { purpose: 'Ambient sound capture for documentary' } });
  mk({ userId: 'stu-chloe', equipmentId: 'dji-mini-4-pro', start: wd(today, -1), end: wd(today, 1), status: 'on_loan', unit: 1 });
  mk({ userId: 'stu-arjun', equipmentId: 'dji-mini-4-pro', start: wd(today, 3), end: span(wd(today, 3), 3), status: 'approved', unit: 1 });
  mk({ userId: 'stu-ethan', equipmentId: 'dji-mini-4-pro', start: wd(today, 3), end: span(wd(today, 3), 3), status: 'approved', unit: 2 });
  mk({ userId: 'stu-aisyah', equipmentId: 'rode-wireless-go-2', start: wd(today, 1), end: span(wd(today, 1), 3), status: 'approved' });
  mk({ userId: 'stu-daniel', equipmentId: 'elegoo-sensor-kit', start: today, end: span(today, 7), status: 'ready' });
  mk({ userId: 'stu-priya', equipmentId: 'tripod-projector-screen', start: today, end: span(today, 2), status: 'ready' });

  mk({ userId: 'stu-aisyah', equipmentId: 'dji-mini-4-pro', start: wd(today, 3), end: span(wd(today, 3), 3), status: 'pending', extra: { purpose: 'Aerial establishing shots of campus for orientation video', project: { title: 'Orientation 2026 video', module: 'CCA — Media Club', supervisor: 'Mr Ravi Kumar', type: 'film' } } });
  mk({ userId: 'stu-arjun', equipmentId: 'cisco-isr-1111', start: wd(today, 1), end: span(wd(today, 1), 10), status: 'pending' });
  mk({ userId: 'stu-chloe', equipmentId: 'dell-xps-15', start: wd(today, 3), end: span(wd(today, 3), 5), status: 'pending', extra: { purpose: 'Building a Unity level for Game Dev assessment' } });
  mk({ userId: 'stu-daniel', equipmentId: 'raspberry-pi-5', start: wd(today, 1), end: span(wd(today, 1), 12), status: 'pending' });
  const priyaKit = 'KIT-EVT2N4';
  mk({ userId: 'stu-priya', equipmentId: 'epson-ef-21', start: wd(today, 5), end: span(wd(today, 5), 2), status: 'pending', extra: { kitId: 'event-night', groupId: priyaKit, purpose: 'Orientation night movie screening at the amphitheatre' } });
  mk({ userId: 'stu-priya', equipmentId: 'jbl-eon-one-compact', start: wd(today, 5), end: span(wd(today, 5), 2), status: 'pending', extra: { kitId: 'event-night', groupId: priyaKit, purpose: 'Orientation night movie screening at the amphitheatre' } });
  mk({ userId: 'stu-ethan', equipmentId: 'macbook-pro-14', start: wd(today, 2), end: span(wd(today, 2), 4), status: 'pending' });

  const students = USERS.filter((u) => u.role === 'student');
  const weighted = equipment.flatMap((e) => Array(Math.max(1, Math.round(e.popularity / 12))).fill(e.id));
  for (let i = 0; i < 230; i += 1) {
    const eqId = pick(rand, weighted);
    const eq = eqById[eqId];
    const start = wd(today, -(80 - Math.floor(rand() * 76)));
    const len = 1 + Math.floor(rand() * Math.min(eq.maxLoanDays, 5));
    let end = addDays(start, len - 1);
    while (isWeekend(end)) end = addDays(end, 1);
    if (end >= addDays(today, -1)) continue;
    const r = rand();
    const status = r > 0.93 ? 'rejected' : r > 0.88 ? 'cancelled' : 'returned';
    mk({
      userId: pick(rand, students).id,
      equipmentId: eqId,
      start,
      end,
      status,
      extra:
        status === 'rejected'
          ? { rejectionReason: 'All units are reserved for a module assessment that week.' }
          : status === 'returned'
            ? { lateDays: rand() > 0.9 ? 1 + Math.floor(rand() * 3) : 0, returnCondition: rand() > 0.94 ? 'fair' : 'good' }
            : {},
    });
  }

  loans.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  audit.sort((a, b) => b.at.localeCompare(a.at));
  audit.forEach((a, i) => {
    a.id = `aud_seed_${i}`;
  });
  maint.forEach(([eqId, n, reason]) => {
    const u = unitOf(eqId, n);
    audit.unshift({ id: `aud_m_${u.id}`, campusId, at: at(addDays(today, -3), 14, 45), userId: staff.id, userName: staff.name, role: 'staff', action: 'Sent to maintenance', equipmentId: eqId, unitId: u.id, loanId: null, from: 'available', to: 'maintenance', note: reason });
  });

  loans.forEach((l) => {
    if (!l.unitId) return;
    const u = units.find((x) => x.id === l.unitId);
    if (l.collection) u.inspections.push({ at: l.collection.at, by: l.collection.by, stage: 'pre-loan', loanId: l.id, condition: l.collection.condition, notes: 'Checked at collection' });
    if (l.return) u.inspections.push({ at: l.return.at, by: l.return.by, stage: 'post-return', loanId: l.id, condition: l.return.condition, notes: l.return.damage || 'No issues' });
  });
  units.forEach((u) => u.inspections.sort((a, b) => b.at.localeCompare(a.at)));

  // Build Reservations and UnitPossession from active holding loans
  const reservations = [];
  const possessions = [];
  loans
    .filter((l) => HOLDING_STATUSES.includes(l.status) && l.unitId)
    .forEach((l) => {
      for (const date of enumerateDates(l.start, l.end)) {
        reservations.push({
          unitKey: `${campusId}#${l.unitId}`,
          date,
          campusId,
          unitId: l.unitId,
          equipmentId: l.equipmentId,
          loanId: l.id,
          createdAt: l.updatedAt,
        });
      }
      if (l.status === 'on_loan') {
        possessions.push({
          unitKey: `${campusId}#${l.unitId}`,
          campusId,
          unitId: l.unitId,
          loanId: l.id,
          borrowerId: l.userId,
          since: l.start,
          at: l.collection?.at ?? l.updatedAt,
        });
      }
    });

  const n = (audience, type, title, body, ts, extra = {}) => ({
    id: `ntf_seed_${type}_${ts}`,
    campusId,
    audience,
    type,
    title,
    body,
    at: ts,
    read: false,
    link: null,
    loanId: null,
    equipmentId: null,
    simulated: false,
    dedupeKey: null,
    ...extra,
  });
  const fLoan = (eqId) => loans.find((l) => l.userId === 'stu-felicia' && l.equipmentId === eqId && ['on_loan', 'ready', 'pending'].includes(l.status));
  const notifications = [
    n('stu-felicia', 'ready', 'Ready to collect · Rode Wireless GO II', 'Show your collection pass at the Media Loan Counter from tomorrow.', new Date(now().getTime() - 2 * 3600e3).toISOString(), { link: `/app/loans/${fLoan('rode-wireless-go-2').id}`, loanId: fLoan('rode-wireless-go-2').id, equipmentId: 'rode-wireless-go-2' }),
    n('stu-felicia', 'submitted', 'Request received', 'We\u2019ve sent your request for Meta Quest 3 to the equipment team.', new Date(now().getTime() - 26 * 3600e3).toISOString(), { link: `/app/requests/${fLoan('meta-quest-3').id}`, loanId: fLoan('meta-quest-3').id, equipmentId: 'meta-quest-3', read: false }),
    n('stu-felicia', 'new_equipment', 'New in VR & AR', 'Meta Quest 3S has been added to the catalogue.', at(addDays(today, -12), 9, 0), { link: '/equipment/meta-quest-3s', equipmentId: 'meta-quest-3s', simulated: true, read: true }),
    n('stu-felicia', 'collected', 'Enjoy your Sony Alpha A6400', 'Please return it to the Media Loan Counter on time.', at(wd(today, -3), 10, 16), { link: `/app/loans/${fLoan('sony-a6400').id}`, loanId: fLoan('sony-a6400').id, equipmentId: 'sony-a6400', read: true }),
    n('stu-felicia', 'rejected', 'Not approved · DJI Mini 4 Pro', 'Drone loans need your supervisor\u2019s written approval and a CAAS-compliant flight plan.', at(addDays(wd(today, -12), -3), 14, 0), { link: '/app/requests', equipmentId: 'dji-mini-4-pro', read: true }),
    n('stu-felicia', 'returned', 'Returned · Apple MacBook Air 13" (M3)', 'Thanks for returning it on time. Shiok!', at(wd(today, -19), 15, 30), { link: '/app/history', equipmentId: 'macbook-air-m3', read: true }),
  ];
  loans
    .filter((l) => l.status === 'pending')
    .forEach((l) => notifications.push(n('staff', 'request', `New request · ${eqById[l.equipmentId].name}`, `${user(l.userId).name} wants it for ${l.start} – ${l.end}.`, l.createdAt, { id: `ntf_req_${l.id}`, link: `/staff/approvals?loan=${l.id}`, loanId: l.id, equipmentId: l.equipmentId })));
  notifications.sort((a, b) => b.at.localeCompare(a.at));

  return {
    campusId,
    settings: { ...DEFAULT_SETTINGS },
    campuses: CAMPUSES,
    locations: LOCATIONS,
    categories: CATEGORIES,
    equipment,
    units,
    kits: KITS,
    projects: PROJECTS,
    users: USERS,
    loans,
    reservations,
    possessions,
    notifications,
    audit,
    waitlist: [],
    favourites: { 'stu-felicia': ['dji-osmo-pocket-3', 'meta-quest-3', 'ipad-pro-pencil', 'aputure-amaran-kit'], 'stu-marcus': ['gopro-hero12'] },
    recent: { 'stu-felicia': ['ipad-pro-pencil', 'dji-rs4-mini', 'meta-quest-3', 'manfrotto-befree'] },
    preferences: {
      'stu-felicia': { subscriptions: ['cameras', 'xr'], collectionReminders: true, returnReminders: true, email: true, push: true },
      'stu-marcus': { subscriptions: ['cameras'], collectionReminders: true, returnReminders: true, email: true, push: false },
    },
  };
}
