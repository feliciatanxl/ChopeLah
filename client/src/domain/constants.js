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
