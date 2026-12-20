/** Loan lifecycle. "overdue" is derived (on_loan past its return date), never stored. */
export const LOAN_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  READY: 'ready',
  ON_LOAN: 'on_loan',
  RETURNED: 'returned',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  OVERDUE: 'overdue',
};

export const STATUS_META = {
  pending: { label: 'Pending approval', short: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', short: 'Approved', tone: 'info' },
  ready: { label: 'Ready for collection', short: 'Ready', tone: 'brand' },
  on_loan: { label: 'On loan', short: 'On loan', tone: 'success' },
  overdue: { label: 'Overdue', short: 'Overdue', tone: 'danger' },
  returned: { label: 'Returned', short: 'Returned', tone: 'neutral' },
  rejected: { label: 'Rejected', short: 'Rejected', tone: 'danger' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', tone: 'neutral' },
};

/** Statuses in which a physical unit is held for the loan's dates. */
export const HOLDING_STATUSES = ['approved', 'ready', 'on_loan'];
/** Statuses that count towards a student's open-loan limit. */
export const OPEN_STATUSES = ['pending', 'approved', 'ready', 'on_loan'];
export const CLOSED_STATUSES = ['returned', 'rejected', 'cancelled'];

/** Allowed transitions. Anything not listed is rejected by the domain layer. */
export const TRANSITIONS = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['ready', 'cancelled'],
  ready: ['on_loan', 'cancelled'],
  on_loan: ['returned'],
  returned: [],
  rejected: [],
  cancelled: [],
};

export const UNIT_STATUS = {
  AVAILABLE: 'available',
  MAINTENANCE: 'maintenance',
  RETIRED: 'retired',
};

export const UNIT_STATUS_META = {
  available: { label: 'Available', tone: 'success' },
  on_loan: { label: 'On loan', tone: 'info' },
  reserved: { label: 'Reserved', tone: 'brand' },
  maintenance: { label: 'Maintenance', tone: 'warning' },
  retired: { label: 'Archived', tone: 'neutral' },
};

export const DEFAULT_SETTINGS = {
  minLeadDays: 1, // earliest collection is the next working day
  bookingWindowDays: 60, // how far ahead students can chope
  maxOpenLoans: 5, // pending + approved + ready + on loan
  maxExtensionDays: 7,
  weekdaysOnly: true, // counters are closed on weekends
  reminderDaysBeforeDue: 1,
};

export class DomainError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}

export const CONDITIONS = [
  { id: 'excellent', label: 'Excellent' },
  { id: 'good', label: 'Good' },
  { id: 'fair', label: 'Fair' },
  { id: 'damaged', label: 'Damaged' },
];

export const conditionLabel = (id) => CONDITIONS.find((c) => c.id === id)?.label ?? id;

export const CATEGORIES_META = [
  { id: 'cameras', name: 'Cameras & Photography', short: 'Cameras', art: 'camera-sony-a6400', tint: '#E9EEFF', blurb: 'Mirrorless bodies, action cams, gimbals and lights.' },
  { id: 'computing', name: 'Laptops & Computing', short: 'Laptops', art: 'laptop-macbook-air', tint: '#EEF0F5', blurb: 'Loan laptops for coding, rendering and editing.' },
  { id: 'audio', name: 'Audio Equipment', short: 'Audio', art: 'headphones-sony-xm5', tint: '#FFF4CC', blurb: 'Wireless mics, podcast kits and studio headphones.' },
  { id: 'xr', name: 'VR & AR', short: 'VR & AR', art: 'vr-meta-quest-3', tint: '#E8F3FF', blurb: 'Standalone headsets for immersive prototypes.' },
  { id: 'iot', name: 'Electronics & IoT', short: 'IoT', art: 'board-raspberry-pi-5', tint: '#E6F4EC', blurb: 'Boards, sensors and test gear for prototypes.' },
  { id: 'events', name: 'Event Equipment', short: 'Events', art: 'projector-epson', tint: '#FDEEE6', blurb: 'Projectors, PA speakers and presenters.' },
  { id: 'creative', name: 'Creative Tools', short: 'Creative', art: 'tablet-wacom-intuos', tint: '#F3EDFF', blurb: 'Pen tablets, iPads and desktop 3D printing.' },
  { id: 'networking', name: 'Networking Equipment', short: 'Networking', art: 'network-cisco-switch', tint: '#EAF1F4', blurb: 'Switches, routers and access points for labs.' },
];

export const categoryById = Object.fromEntries(CATEGORIES_META.map((c) => [c.id, c]));
