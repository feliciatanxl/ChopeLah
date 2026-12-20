/**
 * Request validation helpers. Throws DomainError with clean user-safe messages.
 */
import { DomainError } from '../domain/constants.js';
import { isValidISODate } from '../domain/dates.js';

const CONDITIONS = new Set(['excellent', 'good', 'fair', 'damaged']);
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_KEY_PATTERN = /^equipment\/[a-z0-9-]+\/[a-z0-9-]+\/[a-zA-Z0-9._-]+$/;

export function requireObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DomainError('VALIDATION_ERROR', 'Request body must be a JSON object.');
  }
  return body;
}

export function requireString(val, field, { min = 1, max = 500 } = {}) {
  if (typeof val !== 'string') throw new DomainError('VALIDATION_ERROR', `${field} must be text.`);
  const trimmed = val.trim();
  if (trimmed.length < min) throw new DomainError('VALIDATION_ERROR', `${field} must be at least ${min} characters.`);
  if (trimmed.length > max) throw new DomainError('VALIDATION_ERROR', `${field} must be at most ${max} characters.`);
  return trimmed;
}

export function optionalString(val, { max = 800 } = {}) {
  if (val == null || val === '') return '';
  if (typeof val !== 'string') throw new DomainError('VALIDATION_ERROR', 'Expected text value.');
  return val.trim().slice(0, max);
}

export function requireISODate(val, field) {
  if (!isValidISODate(val)) {
    throw new DomainError('INVALID_DATES', `${field} must be a valid YYYY-MM-DD date.`);
  }
  return val;
}

export function validateCondition(val, fallback = 'good') {
  const c = val ?? fallback;
  if (!CONDITIONS.has(c)) {
    throw new DomainError('VALIDATION_ERROR', 'Condition must be excellent, good, fair, or damaged.');
  }
  return c;
}

export function validateEquipmentInput(raw, { isCreate = false } = {}) {
  const b = requireObject(raw);
  const out = {};

  if (isCreate || b.name !== undefined) out.name = requireString(b.name, 'Model name', { min: 3, max: 80 });
  if (isCreate || b.brand !== undefined) out.brand = requireString(b.brand, 'Brand', { min: 1, max: 40 });
  if (isCreate || b.category !== undefined) out.category = requireString(b.category, 'Category', { min: 1, max: 40 });
  if (isCreate || b.location !== undefined) out.location = requireString(b.location, 'Collection point', { min: 1, max: 40 });
  if (isCreate || b.summary !== undefined) out.summary = requireString(b.summary, 'One-line summary', { min: 10, max: 160 });

  if (b.description !== undefined) out.description = optionalString(b.description, { max: 800 });

  if (isCreate || b.maxLoanDays !== undefined) {
    const n = Number(b.maxLoanDays ?? 5);
    if (!Number.isInteger(n) || n < 1 || n > 30) {
      throw new DomainError('VALIDATION_ERROR', 'Maximum loan days must be a whole number between 1 and 30.');
    }
    out.maxLoanDays = n;
  }

  if (isCreate || b.tagPrefix !== undefined) {
    const p = requireString(b.tagPrefix || 'EQP', 'Asset tag prefix', { min: 2, max: 4 }).toUpperCase();
    if (!/^[A-Z]{2,4}$/.test(p)) {
      throw new DomainError('VALIDATION_ERROR', 'Asset tag prefix must be 2–4 capital letters (e.g. CAM).');
    }
    out.tagPrefix = p;
  }

  if (b.accessories !== undefined) {
    if (!Array.isArray(b.accessories)) throw new DomainError('VALIDATION_ERROR', 'Accessories must be a list.');
    out.accessories = b.accessories.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  } else if (isCreate) {
    out.accessories = [];
  }

  if (b.requirements !== undefined) {
    if (!Array.isArray(b.requirements)) throw new DomainError('VALIDATION_ERROR', 'Requirements must be a list.');
    out.requirements = b.requirements.map((x) => String(x).trim()).filter(Boolean).slice(0, 20);
  } else if (isCreate) {
    out.requirements = [];
  }

  if (b.specs !== undefined) {
    if (!b.specs || typeof b.specs !== 'object' || Array.isArray(b.specs)) {
      throw new DomainError('VALIDATION_ERROR', 'Specs must be key-value pairs.');
    }
    out.specs = Object.fromEntries(
      Object.entries(b.specs)
        .slice(0, 25)
        .map(([k, v]) => [String(k).trim().slice(0, 60), String(v).trim().slice(0, 120)])
        .filter(([k]) => k),
    );
  } else if (isCreate) {
    out.specs = {};
  }

  if (b.photoKeys !== undefined) {
    if (!Array.isArray(b.photoKeys) || b.photoKeys.length > 4) {
      throw new DomainError('VALIDATION_ERROR', 'Up to 4 photo keys may be attached.');
    }
    for (const key of b.photoKeys) {
      if (typeof key !== 'string' || !VALID_KEY_PATTERN.test(key) || key.includes('..')) {
        throw new DomainError('VALIDATION_ERROR', 'Invalid photo object key.');
      }
    }
    out.photoKeys = b.photoKeys;
  } else if (b.photos !== undefined) {
    // Allow durable object keys or safe relative art paths; reject raw huge data URLs or external URLs in HTTP mode.
    if (!Array.isArray(b.photos) || b.photos.length > 4) {
      throw new DomainError('VALIDATION_ERROR', 'Up to 4 photos may be attached.');
    }
    out.photoKeys = b.photos.filter((p) => typeof p === 'string' && VALID_KEY_PATTERN.test(p) && !p.includes('..'));
  }

  if (isCreate && b.id !== undefined) {
    out.id = optionalString(b.id, { max: 48 });
  }

  return out;
}

export function validateUnitCreateInput(raw) {
  const b = requireObject(raw);
  const assetTag = b.assetTag !== undefined && b.assetTag !== '' ? requireString(b.assetTag, 'Asset tag', { min: 2, max: 24 }).toUpperCase() : '';
  if (assetTag && !/^[A-Z0-9-]{2,24}$/.test(assetTag)) {
    throw new DomainError('VALIDATION_ERROR', 'Asset tag may only contain letters, digits, and hyphens.');
  }
  const serial = optionalString(b.serial, { max: 64 });
  const condition = validateCondition(b.condition, 'excellent');
  const location = b.location ? requireString(b.location, 'Collection point', { min: 1, max: 40 }) : undefined;
  return { assetTag, serial, condition, location };
}

export function validateUnitPatchInput(raw) {
  const b = requireObject(raw);
  const out = {};
  if (b.serial !== undefined) out.serial = optionalString(b.serial, { max: 64 });
  if (b.condition !== undefined) out.condition = validateCondition(b.condition);
  if (b.location !== undefined) out.location = requireString(b.location, 'Collection point', { min: 1, max: 40 });
  if (b.notes !== undefined) out.notes = optionalString(b.notes, { max: 300 });
  return out;
}

export function validateUploadRequest(raw, maxBytes) {
  const b = requireObject(raw);
  const contentType = requireString(b.contentType, 'Content type', { min: 5, max: 64 }).toLowerCase();
  if (!ALLOWED_IMAGE_MIME.has(contentType)) {
    throw new DomainError('VALIDATION_ERROR', 'Only JPG, PNG, or WebP images are allowed.');
  }
  const size = Number(b.size);
  if (!Number.isFinite(size) || size <= 0) {
    throw new DomainError('VALIDATION_ERROR', 'File size must be a positive number.');
  }
  if (size > maxBytes) {
    throw new DomainError('PAYLOAD_TOO_LARGE', `Image exceeds the ${Math.round(maxBytes / 1024)} KB limit.`);
  }
  const equipmentId = b.equipmentId ? requireString(b.equipmentId, 'Equipment ID', { min: 1, max: 64 }).toLowerCase().replace(/[^a-z0-9-]/g, '') : 'draft';
  return { contentType, size, equipmentId: equipmentId || 'draft' };
}

export function validateLoanRequestInput(raw) {
  const b = requireObject(raw);
  const equipmentId = requireString(b.equipmentId, 'Equipment ID', { min: 1, max: 64 });
  const start = requireISODate(b.start, 'Collection date');
  const end = requireISODate(b.end, 'Return date');
  const purpose = optionalString(b.purpose, { max: 400 });
  if (purpose.length < 10) {
    throw new DomainError('VALIDATION_ERROR', 'Tell staff a little more about your purpose (at least 10 characters).');
  }
  const p = b.project && typeof b.project === 'object' ? b.project : {};
  const project = {
    title: optionalString(p.title, { max: 80 }),
    module: optionalString(p.module, { max: 80 }),
    supervisor: optionalString(p.supervisor, { max: 80 }),
    type: optionalString(p.type, { max: 40 }),
  };
  return { equipmentId, start, end, purpose, project, kitId: b.kitId ? optionalString(b.kitId, { max: 64 }) : null };
}

export function validateKitRequestInput(raw) {
  const b = requireObject(raw);
  if (!Array.isArray(b.equipmentIds) || b.equipmentIds.length === 0) {
    throw new DomainError('EMPTY', 'Choose at least one item from the kit.');
  }
  if (b.equipmentIds.length > 10) {
    throw new DomainError('VALIDATION_ERROR', 'A kit request can include at most 10 items.');
  }
  const equipmentIds = [...new Set(b.equipmentIds.map((x) => requireString(x, 'Equipment ID', { min: 1, max: 64 })))];
  const start = requireISODate(b.start, 'Collection date');
  const end = requireISODate(b.end, 'Return date');
  const purpose = optionalString(b.purpose, { max: 400 });
  if (purpose.length < 10) {
    throw new DomainError('VALIDATION_ERROR', 'Tell staff a little more about your purpose (at least 10 characters).');
  }
  const p = b.project && typeof b.project === 'object' ? b.project : {};
  const project = {
    title: optionalString(p.title, { max: 80 }),
    module: optionalString(p.module, { max: 80 }),
    supervisor: optionalString(p.supervisor, { max: 80 }),
    type: optionalString(p.type, { max: 40 }),
  };
  return { equipmentIds, start, end, purpose, project, kitId: b.kitId ? optionalString(b.kitId, { max: 64 }) : null };
}
