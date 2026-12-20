/**
 * Local loopback substitute for S3 presigned photo uploads during local dev & tests.
 * Excluded from the Lambda deployment ZIP.
 */
import crypto from 'node:crypto';
import { DomainError } from '../domain/constants.js';

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export class LocalPhotoStorage {
  constructor({ baseUrl = '', maxBytes = 1024 * 1024, ttlSeconds = 300 } = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.maxBytes = maxBytes;
    this.ttlSeconds = ttlSeconds;
    this.tickets = new Map(); // ticket -> { key, contentType, size, expiresAt }
    this.objects = new Map(); // key -> { contentType, size, buffer }
  }

  setBaseUrl(url) {
    this.baseUrl = url.replace(/\/$/, '');
  }

  async createUploadRequest({ campusId, equipmentId, contentType, size }) {
    const ext = EXT_BY_MIME[contentType];
    if (!ext) throw new DomainError('VALIDATION_ERROR', 'Unsupported image type.');
    const key = `equipment/${campusId}/${equipmentId}/${crypto.randomUUID()}.${ext}`;
    const ticket = crypto.randomBytes(18).toString('hex');
    this.tickets.set(ticket, {
      key,
      contentType,
      size,
      expiresAt: Date.now() + this.ttlSeconds * 1000,
    });
    return {
      key,
      uploadUrl: `${this.baseUrl}/__local-uploads/${ticket}`,
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      expiresIn: this.ttlSeconds,
    };
  }

  acceptLocalPut(ticket, contentType, buffer) {
    const rec = this.tickets.get(ticket);
    if (!rec) throw new DomainError('NOT_FOUND', 'Upload URL not found.');
    if (Date.now() > rec.expiresAt) {
      this.tickets.delete(ticket);
      throw new DomainError('EXPIRED', 'Upload URL has expired.');
    }
    const normalizedType = String(contentType || '').split(';')[0].trim().toLowerCase();
    if (normalizedType !== rec.contentType || !EXT_BY_MIME[normalizedType]) {
      throw new DomainError('VALIDATION_ERROR', 'Upload Content-Type does not match presigned request.');
    }
    if (!buffer || buffer.length === 0 || buffer.length > this.maxBytes) {
      throw new DomainError('PAYLOAD_TOO_LARGE', 'Uploaded image exceeds size limit.');
    }
    this.tickets.delete(ticket);
    this.objects.set(rec.key, { contentType: normalizedType, size: buffer.length, buffer });
    return { key: rec.key, size: buffer.length };
  }

  getLocalObject(key) {
    return this.objects.get(key) ?? null;
  }

  async verifyUploadedKey(key, campusId) {
    const expectedPrefix = `equipment/${campusId}/`;
    if (!String(key).startsWith(expectedPrefix) || String(key).includes('..')) {
      throw new DomainError('FORBIDDEN', 'Photo key does not belong to your campus.');
    }
    const obj = this.objects.get(key);
    if (!obj) {
      throw new DomainError('VALIDATION_ERROR', 'Photo has not been uploaded yet.');
    }
    if (!EXT_BY_MIME[obj.contentType]) {
      throw new DomainError('VALIDATION_ERROR', 'Uploaded file is not an allowed image type.');
    }
    if (obj.size <= 0 || obj.size > this.maxBytes) {
      throw new DomainError('PAYLOAD_TOO_LARGE', 'Uploaded image exceeds size limit.');
    }
    return true;
  }

  async resolveViewUrls(keys = []) {
    if (!keys?.length) return [];
    return keys.map((k) => `${this.baseUrl}/uploads/object/${encodeURIComponent(k)}`);
  }
}
