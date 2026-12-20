/**
 * Reference data: campuses, collection points and categories.
 * All names are fictional demonstration data.
 */
export const CAMPUSES = [
  { id: 'north', name: 'North Campus', short: 'North', active: true, address: '180 Demo Avenue, Singapore 569830' },
  { id: 'city', name: 'City Campus', short: 'City', active: false, address: 'Opening in a future rollout' },
];

export const LOCATIONS = [
  {
    id: 'media-counter',
    campusId: 'north',
    name: 'Media Loan Counter',
    short: 'Media Counter',
    room: 'Block L · Level 2 · L2-14',
    hours: 'Mon–Fri, 9:00 am – 5:30 pm',
    directions: 'Take lift lobby B to level 2. The counter is beside the Recording Studios.',
  },
  {
    id: 'it-hub',
    campusId: 'north',
    name: 'IT Equipment Hub',
    short: 'IT Hub',
    room: 'Block A · Level 4 · A4-02',
    hours: 'Mon–Fri, 8:30 am – 6:00 pm',
    directions: 'Next to the School of IT general office, opposite the Cisco lab.',
  },
  {
    id: 'makerspace',
    campusId: 'north',
    name: 'Makerspace Counter',
    short: 'Makerspace',
    room: 'Block E · Level 1 · E1-08',
    hours: 'Mon–Fri, 10:00 am – 6:00 pm',
    directions: 'Ground floor of Block E, enter through the glass doors facing the canteen.',
  },
  {
    id: 'student-life',
    campusId: 'north',
    name: 'Student Life Store',
    short: 'Student Life',
    room: 'Block S · Level 1 · S1-21',
    hours: 'Mon–Fri, 9:00 am – 5:00 pm',
    directions: 'Inside the Student Life Centre, beside the CCA booking desk.',
  },
];

/**
 * `tint` drives the soft studio backdrop behind category art.
 * `art` points to a representative product render.
 */
export const CATEGORIES = [
  { id: 'cameras', name: 'Cameras & Photography', short: 'Cameras', art: 'camera-sony-a6400', tint: '#E9EEFF', blurb: 'Mirrorless bodies, action cams, gimbals and lights.' },
  { id: 'computing', name: 'Laptops & Computing', short: 'Laptops', art: 'laptop-macbook-air', tint: '#EEF0F5', blurb: 'Loan laptops for coding, rendering and editing.' },
  { id: 'audio', name: 'Audio Equipment', short: 'Audio', art: 'headphones-sony-xm5', tint: '#FFF4CC', blurb: 'Wireless mics, podcast kits and studio headphones.' },
  { id: 'xr', name: 'VR & AR', short: 'VR & AR', art: 'vr-meta-quest-3', tint: '#E8F3FF', blurb: 'Standalone headsets for immersive prototypes.' },
  { id: 'iot', name: 'Electronics & IoT', short: 'IoT', art: 'board-raspberry-pi-5', tint: '#E6F4EC', blurb: 'Boards, sensors and test gear for prototypes.' },
  { id: 'events', name: 'Event Equipment', short: 'Events', art: 'projector-epson', tint: '#FDEEE6', blurb: 'Projectors, PA speakers and presenters.' },
  { id: 'creative', name: 'Creative Tools', short: 'Creative', art: 'tablet-wacom-intuos', tint: '#F3EDFF', blurb: 'Pen tablets, iPads and desktop 3D printing.' },
  { id: 'networking', name: 'Networking Equipment', short: 'Networking', art: 'network-cisco-switch', tint: '#EAF1F4', blurb: 'Switches, routers and access points for labs.' },
];

export const categoryById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const locationById = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));

export const CONDITIONS = [
  { id: 'excellent', label: 'Excellent' },
  { id: 'good', label: 'Good' },
  { id: 'fair', label: 'Fair' },
  { id: 'damaged', label: 'Damaged' },
];
export const conditionLabel = (id) => CONDITIONS.find((c) => c.id === id)?.label ?? id;
