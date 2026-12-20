/** Shared loan/unit constants and DomainError (aligned with client/src/domain/constants.js). */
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

export const HOLDING_STATUSES = ['approved', 'ready', 'on_loan'];
export const OPEN_STATUSES = ['pending', 'approved', 'ready', 'on_loan'];
export const CLOSED_STATUSES = ['returned', 'rejected', 'cancelled'];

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

export const DEFAULT_SETTINGS = {
  minLeadDays: 1,
  bookingWindowDays: 60,
  maxOpenLoans: 5,
  maxExtensionDays: 7,
  weekdaysOnly: true,
  reminderDaysBeforeDue: 1,
};

/** DynamoDB TransactWriteItems supports up to 100 items per transaction. */
export const DYNAMO_MAX_TX_ITEMS = 100;
/** Reserve headroom for loan, unit, possession, audit and notifications inside a single transaction. */
export const MAX_RESERVATION_DAYS_PER_TX = 60;

export class DomainError extends Error {
  constructor(code, message, statusCode = null, details = null) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
    this.statusCode = statusCode ?? defaultStatusForCode(code);
  }
}

export function defaultStatusForCode(code) {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
    case 'UNIT_OUT':
    case 'UNIT_UNAVAILABLE':
    case 'NO_UNIT':
    case 'BAD_UNIT':
    case 'INVALID_TRANSITION':
    case 'DUPLICATE':
    case 'IN_USE':
    case 'HAS_OVERDUE':
    case 'LIMIT':
    case 'PENDING':
    case 'OVERDUE':
    case 'UNAVAILABLE':
    case 'ARCHIVED':
      return 409;
    case 'PAYLOAD_TOO_LARGE':
      return 413;
    case 'INVALID_DATES':
    case 'VALIDATION_ERROR':
    case 'REASON':
    case 'INVALID':
    case 'EMPTY':
    case 'EXPIRED':
      return 400;
    default:
      return 400;
  }
}
