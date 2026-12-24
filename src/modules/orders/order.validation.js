import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';

const VALID_ORDER_STATUSES = new Set([
  'pending',
  'paid',
  'completed',
  'failed',
  'cancelled',
]);

/**
 * Validate MongoDB ObjectId route parameter.
 * @param {string} id
 * @param {string} [label='ID']
 */
export function validateObjectIdParam(id, label = 'ID') {
  if (!id || !ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new ObjectId(id);
}

/**
 * Validate buyer order listing query parameters.
 * @param {Record<string, unknown>} query
 */
export function validateBuyerOrderQuery(query = {}) {
  const status = typeof query.status === 'string' ? query.status.trim() : undefined;
  if (status && !VALID_ORDER_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid order status filter');
  }

  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  return { status, page, limit };
}

/**
 * Validate optional checkout initialization payload.
 * @param {unknown} payload
 */
export function validateInitCheckoutInput(payload = {}) {
  if (payload !== undefined && (typeof payload !== 'object' || Array.isArray(payload) || payload === null)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const body = payload || {};
  let phone;
  if (body.phone !== undefined && body.phone !== null) {
    if (typeof body.phone !== 'string') {
      throw new AppError(400, 'Phone must be a string');
    }
    const trimmed = body.phone.trim();
    if (trimmed.length > 30) {
      throw new AppError(400, 'Phone must not exceed 30 characters');
    }
    phone = trimmed || undefined;
  }

  return { phone };
}

/**
 * Extract SSLCommerz callback parameters from params, body, and query.
 * @param {import('express').Request} req
 */
export function extractCallbackParams(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const query = req.query && typeof req.query === 'object' ? req.query : {};

  const tranId = String(req.params?.tranId || body.tran_id || query.tran_id || '').trim();
  const valId = String(body.val_id || query.val_id || '').trim();
  const error = String(body.error || query.error || '').trim();

  return { tranId, valId, error };
}
