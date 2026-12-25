import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';

function validateRatingValue(rawRating) {
  const rating = Number(rawRating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, 'Rating must be an integer between 1 and 5');
  }
  return rating;
}

function validateCommentValue(rawComment) {
  if (rawComment === undefined || rawComment === null) {
    return '';
  }
  if (typeof rawComment !== 'string') {
    throw new AppError(400, 'Comment must be a string');
  }
  const trimmed = rawComment.trim();
  if (trimmed.length > 2000) {
    throw new AppError(400, 'Comment must not exceed 2000 characters');
  }
  return trimmed;
}

/**
 * Validate ObjectId route/query parameter.
 * @param {unknown} rawId
 * @param {string} [label='ID']
 */
export function validateReviewObjectId(rawId, label = 'review ID') {
  if (typeof rawId !== 'string' || !ObjectId.isValid(rawId.trim())) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new ObjectId(rawId.trim());
}

/**
 * Validate buyer review creation payload.
 * @param {unknown} payload
 */
export function validateCreateReviewInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const productId = validateReviewObjectId(payload.productId, 'product ID');
  const rating = validateRatingValue(payload.rating);
  const comment = validateCommentValue(payload.comment);

  return { productId, rating, comment };
}

/**
 * Validate buyer review update payload.
 * @param {unknown} payload
 */
export function validateUpdateReviewInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const updates = {};
  if ('rating' in payload) {
    updates.rating = validateRatingValue(payload.rating);
  }
  if ('comment' in payload) {
    updates.comment = validateCommentValue(payload.comment);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, 'At least one field (rating or comment) is required');
  }

  return updates;
}

/**
 * Validate seller review listing query filters (`productId`, `rating`, pagination).
 * @param {Record<string, unknown>} query
 */
export function validateSellerReviewQuery(query = {}) {
  const productId =
    typeof query.productId === 'string' && query.productId.trim()
      ? validateReviewObjectId(query.productId, 'product ID')
      : undefined;

  let rating;
  if (query.rating !== undefined && query.rating !== '') {
    rating = validateRatingValue(query.rating);
  }

  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  return { productId, rating, page, limit };
}

/**
 * Validate public product review pagination query.
 * @param {Record<string, unknown>} query
 */
export function validateProductReviewQuery(query = {}) {
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 10);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;
  return { page, limit };
}

/**
 * Validate admin review list query filters.
 * @param {Record<string, unknown>} query
 */
export function validateAdminReviewQuery(query = {}) {
  const productId =
    typeof query.productId === 'string' && query.productId.trim()
      ? validateReviewObjectId(query.productId, 'product ID')
      : undefined;

  let rating;
  if (query.rating !== undefined && query.rating !== '') {
    rating = validateRatingValue(query.rating);
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  return { productId, rating, search, page, limit };
}

/**
 * Validate admin review moderation deletion payload (requires moderation reason).
 * @param {unknown} payload
 */
export function validateModerationReasonInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Moderation reason is required');
  }

  const rawReason = payload.reason ?? payload.moderationReason;
  if (typeof rawReason !== 'string') {
    throw new AppError(400, 'Moderation reason is required');
  }

  const reason = rawReason.trim();
  if (reason.length < 3 || reason.length > 500) {
    throw new AppError(400, 'Moderation reason must be between 3 and 500 characters');
  }

  return { reason };
}
