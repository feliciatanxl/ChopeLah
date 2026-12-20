/**
 * Private S3 storage adapter for equipment photos.
 * - Generates server-controlled object keys scoped by campus & equipment.
 * - Issues short-lived PUT presigned URLs restricted by Content-Type and Content-Length.
 * - Verifies uploaded objects via HeadObject before attaching keys to equipment records.
 * - Issues short-lived GET presigned URLs when serving equipment records to browsers.
 */
import crypto from 'node:crypto';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DomainError } from '../domain/constants.js';

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export class S3PhotoStorage {
  constructor({ bucket, region, maxBytes, ttlSeconds }) {
    this.bucket = bucket;
    this.maxBytes = maxBytes;
    this.ttlSeconds = ttlSeconds;
    this.client = new S3Client({ region });
  }

  async createUploadRequest({ campusId, equipmentId, contentType, size }) {
    const ext = EXT_BY_MIME[contentType];
    if (!ext) throw new DomainError('VALIDATION_ERROR', 'Unsupported image type.');
    const key = `equipment/${campusId}/${equipmentId}/${crypto.randomUUID()}.${ext}`;
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: size,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, { expiresIn: this.ttlSeconds });
    return {
      key,
      uploadUrl,
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      expiresIn: this.ttlSeconds,
    };
  }

  async verifyUploadedKey(key, campusId) {
    const expectedPrefix = `equipment/${campusId}/`;
    if (!String(key).startsWith(expectedPrefix) || String(key).includes('..')) {
      throw new DomainError('FORBIDDEN', 'Photo key does not belong to your campus.');
    }
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      const type = (head.ContentType || '').toLowerCase();
      if (!EXT_BY_MIME[type]) {
        throw new DomainError('VALIDATION_ERROR', 'Uploaded file is not an allowed image type.');
      }
      if (!head.ContentLength || head.ContentLength > this.maxBytes) {
        throw new DomainError('PAYLOAD_TOO_LARGE', 'Uploaded image exceeds size limit.');
      }
      return true;
    } catch (err) {
      if (err instanceof DomainError) throw err;
      throw new DomainError('VALIDATION_ERROR', 'Uploaded photo could not be verified in S3 storage.');
    }
  }

  async resolveViewUrls(keys = []) {
    if (!keys?.length) return [];
    return Promise.all(
      keys.map((Key) =>
        getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key }), {
          expiresIn: Math.max(this.ttlSeconds, 900),
        }),
      ),
    );
  }
}
