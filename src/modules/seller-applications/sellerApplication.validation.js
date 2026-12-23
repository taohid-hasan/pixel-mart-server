import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';

const VALID_APPLICATION_STATUSES = new Set(['pending', 'approved', 'rejected']);
const VALID_REVIEW_ACTIONS = new Set(['approved', 'rejected']);

function validateContactInfo(contactInfo) {
  if (typeof contactInfo === 'string') {
    const trimmed = contactInfo.trim();
    if (trimmed.length < 3 || trimmed.length > 300) {
      throw new AppError(400, 'Contact info must be between 3 and 300 characters');
    }
    return trimmed;
  }

  if (contactInfo && typeof contactInfo === 'object' && !Array.isArray(contactInfo)) {
    const sanitized = {};
    for (const [key, value] of Object.entries(contactInfo)) {
      if (typeof value === 'string' && value.trim()) {
        const trimmed = value.trim();
        if (trimmed.length > 200) {
          throw new AppError(400, `Contact field ${key} must not exceed 200 characters`);
        }
        sanitized[key] = trimmed;
      }
    }
    if (Object.keys(sanitized).length === 0) {
      throw new AppError(400, 'Contact info must include at least one non-empty value');
    }
    return sanitized;
  }

  throw new AppError(400, 'Contact info is required');
}

/**
 * Validate buyer seller application submission payload.
 * @param {unknown} payload
 */
export function validateSellerApplicationInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const { storeName, storeDescription } = payload;
  const rawContactInfo = payload.contactInfo ?? payload.contact;

  if (typeof storeName !== 'string') {
    throw new AppError(400, 'Store name is required');
  }
  const trimmedStoreName = storeName.trim();
  if (trimmedStoreName.length < 2 || trimmedStoreName.length > 100) {
    throw new AppError(400, 'Store name must be between 2 and 100 characters');
  }

  if (typeof storeDescription !== 'string') {
    throw new AppError(400, 'Store description is required');
  }
  const trimmedDescription = storeDescription.trim();
  if (trimmedDescription.length < 3 || trimmedDescription.length > 1000) {
    throw new AppError(400, 'Store description must be between 3 and 1000 characters');
  }

  const contactInfo = validateContactInfo(rawContactInfo);

  return {
    storeName: trimmedStoreName,
    storeDescription: trimmedDescription,
    contactInfo,
  };
}

/**
 * Validate admin listing query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateApplicationListQuery(query = {}) {
  const status = typeof query.status === 'string' ? query.status.trim() : undefined;
  if (status && !VALID_APPLICATION_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid application status filter');
  }

  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
  const search = typeof query.search === 'string' ? query.search.trim() : '';

  return { status, page, limit, search };
}

/**
 * Validate MongoDB ObjectId route parameter.
 * @param {string} id
 */
export function validateObjectId(id) {
  if (!id || !ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid application ID');
  }
  return new ObjectId(id);
}

/**
 * Validate admin review payload for approve/reject actions.
 * @param {unknown} payload
 * @param {'approved' | 'rejected'} [forcedStatus]
 */
export function validateReviewPayload(payload, forcedStatus) {
  if (payload !== undefined && (typeof payload !== 'object' || Array.isArray(payload) || payload === null)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const body = payload || {};
  const status = forcedStatus || body.status;

  if (!VALID_REVIEW_ACTIONS.has(status)) {
    throw new AppError(400, 'Review status must be approved or rejected');
  }

  let reviewNote = null;
  if (body.reviewNote !== undefined && body.reviewNote !== null) {
    if (typeof body.reviewNote !== 'string') {
      throw new AppError(400, 'Review note must be a string');
    }
    const trimmedNote = body.reviewNote.trim();
    if (trimmedNote.length > 500) {
      throw new AppError(400, 'Review note must not exceed 500 characters');
    }
    reviewNote = trimmedNote || null;
  }

  return { status, reviewNote };
}
