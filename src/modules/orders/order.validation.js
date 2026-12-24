import { AppError } from '../../utils/AppError.js';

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
