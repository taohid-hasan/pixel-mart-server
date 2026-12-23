import { AppError } from '../../utils/AppError.js';

const ALLOWED_PROFILE_FIELDS = new Set(['name', 'image', 'phone', 'bio']);

/**
 * Validate and sanitize profile update payloads (name, image, phone, bio only).
 * @param {unknown} payload
 * @returns {{ name?: string, image?: string | null, phone?: string | null, bio?: string | null }}
 */
export function validateProfileUpdate(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const keys = Object.keys(payload);
  if (keys.length === 0) {
    throw new AppError(400, 'At least one field (name, image, phone, bio) is required');
  }

  const invalidFields = keys.filter((key) => !ALLOWED_PROFILE_FIELDS.has(key));
  if (invalidFields.length > 0) {
    throw new AppError(400, 'Only name, image, phone, and bio can be updated', {
      invalidFields,
    });
  }

  const updates = {};

  if ('name' in payload) {
    if (typeof payload.name !== 'string') {
      throw new AppError(400, 'Name must be a string');
    }
    const trimmedName = payload.name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 100) {
      throw new AppError(400, 'Name must be between 1 and 100 characters');
    }
    updates.name = trimmedName;
  }

  if ('image' in payload) {
    if (payload.image === null || payload.image === '') {
      updates.image = null;
    } else if (typeof payload.image === 'string') {
      const trimmedImage = payload.image.trim();
      if (!trimmedImage) {
        updates.image = null;
      } else {
        let parsedUrl;
        try {
          parsedUrl = new URL(trimmedImage);
        } catch {
          throw new AppError(400, 'Image must be a valid HTTP/HTTPS URL');
        }
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new AppError(400, 'Image must be a valid HTTP/HTTPS URL');
        }
        updates.image = trimmedImage;
      }
    } else {
      throw new AppError(400, 'Image must be a URL string or null');
    }
  }

  if ('phone' in payload) {
    if (payload.phone === null || payload.phone === '') {
      updates.phone = null;
    } else if (typeof payload.phone === 'string') {
      const trimmedPhone = payload.phone.trim();
      if (trimmedPhone.length > 30) {
        throw new AppError(400, 'Phone must not exceed 30 characters');
      }
      updates.phone = trimmedPhone || null;
    } else {
      throw new AppError(400, 'Phone must be a string or null');
    }
  }

  if ('bio' in payload) {
    if (payload.bio === null || payload.bio === '') {
      updates.bio = null;
    } else if (typeof payload.bio === 'string') {
      const trimmedBio = payload.bio.trim();
      if (trimmedBio.length > 500) {
        throw new AppError(400, 'Bio must not exceed 500 characters');
      }
      updates.bio = trimmedBio || null;
    } else {
      throw new AppError(400, 'Bio must be a string or null');
    }
  }

  return updates;
}
