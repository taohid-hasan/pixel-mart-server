import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';

const VALID_ROLES = new Set(['admin', 'seller', 'buyer']);
const VALID_USER_STATUSES = new Set(['active', 'blocked']);
const VALID_PRODUCT_STATUSES = new Set(['pending', 'approved', 'rejected', 'archived']);
const VALID_ORDER_STATUSES = new Set([
  'pending',
  'paid',
  'completed',
  'failed',
  'cancelled',
]);

function parsePagination(query = {}) {
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  return { page, limit, search };
}

/**
 * Validate MongoDB ObjectId parameter.
 * @param {unknown} rawId
 * @param {string} [label='ID']
 */
export function validateAdminObjectId(rawId, label = 'ID') {
  if (typeof rawId !== 'string' || !ObjectId.isValid(rawId.trim())) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new ObjectId(rawId.trim());
}

/**
 * Validate admin user list query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateAdminUserQuery(query = {}) {
  const { page, limit, search } = parsePagination(query);

  const role = typeof query.role === 'string' && query.role.trim() ? query.role.trim() : undefined;
  if (role && !VALID_ROLES.has(role)) {
    throw new AppError(400, 'Invalid role filter');
  }

  const status =
    typeof query.status === 'string' && query.status.trim() ? query.status.trim() : undefined;
  if (status && !VALID_USER_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid user status filter');
  }

  return { page, limit, search, role, status };
}

/**
 * Validate admin role change payload.
 * @param {unknown} payload
 */
export function validateChangeUserRoleInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const role = typeof payload.role === 'string' ? payload.role.trim() : '';
  if (!VALID_ROLES.has(role)) {
    throw new AppError(400, 'Role must be admin, seller, or buyer');
  }

  return { role };
}

/**
 * Validate admin user status update payload.
 * @param {unknown} payload
 */
export function validateUserStatusInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const status = typeof payload.status === 'string' ? payload.status.trim() : '';
  if (!VALID_USER_STATUSES.has(status)) {
    throw new AppError(400, 'Status must be active or blocked');
  }

  return { status };
}

/**
 * Validate admin product list query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateAdminProductQuery(query = {}) {
  const { page, limit, search } = parsePagination(query);

  const status =
    typeof query.status === 'string' && query.status.trim() ? query.status.trim() : undefined;
  if (status && !VALID_PRODUCT_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid product status filter');
  }

  const category =
    typeof query.category === 'string' && query.category.trim()
      ? query.category.trim()
      : undefined;

  const sellerId =
    typeof query.sellerId === 'string' && query.sellerId.trim()
      ? validateAdminObjectId(query.sellerId, 'seller ID')
      : undefined;

  return { page, limit, search, status, category, sellerId };
}

/**
 * Validate optional product approval payload.
 * @param {unknown} payload
 */
export function validateApproveProductInput(payload = {}) {
  if (payload !== undefined && (typeof payload !== 'object' || Array.isArray(payload) || payload === null)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  const body = payload || {};
  const result = {};
  if ('isFeatured' in body) {
    if (typeof body.isFeatured !== 'boolean') {
      throw new AppError(400, 'isFeatured must be a boolean');
    }
    result.isFeatured = body.isFeatured;
  }
  return result;
}

/**
 * Validate product rejection payload (requires rejection reason).
 * @param {unknown} payload
 */
export function validateRejectProductInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Rejection reason is required');
  }

  const rawReason = payload.reason ?? payload.rejectionReason;
  if (typeof rawReason !== 'string') {
    throw new AppError(400, 'Rejection reason is required');
  }

  const reason = rawReason.trim();
  if (reason.length < 3 || reason.length > 500) {
    throw new AppError(400, 'Rejection reason must be between 3 and 500 characters');
  }

  return { reason };
}

/**
 * Validate admin order/payment list query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateAdminOrderOrPaymentQuery(query = {}) {
  const { page, limit, search } = parsePagination(query);

  const status =
    typeof query.status === 'string' && query.status.trim() ? query.status.trim() : undefined;
  if (status && !VALID_ORDER_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid status filter');
  }

  return { page, limit, search, status };
}
