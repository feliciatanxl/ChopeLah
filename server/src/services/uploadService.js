/**
 * Staff-only photo upload presign service.
 */
import { DomainError } from '../domain/constants.js';
import { validateUploadRequest } from '../validation/schemas.js';

export class UploadService {
  constructor(storage, config) {
    this.storage = storage;
    this.config = config;
  }

  async createEquipmentPhotoUpload(actor, rawBody) {
    if (!actor || actor.role !== 'staff') {
      throw new DomainError('FORBIDDEN', 'Only staff can upload equipment photos.', 403);
    }
    if (!this.storage) {
      throw new DomainError('UNAVAILABLE', 'Photo storage is not configured.', 503);
    }
    const { contentType, size, equipmentId } = validateUploadRequest(rawBody, this.config.uploadMaxBytes);
    return this.storage.createUploadRequest({
      campusId: actor.campusId,
      equipmentId,
      contentType,
      size,
    });
  }
}
