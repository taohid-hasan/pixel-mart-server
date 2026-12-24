import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';

/**
 * Validate productId passed in body or route params.
 * @param {unknown} rawId
 */
export function validateCartProductId(rawId) {
  if (typeof rawId !== 'string' || !ObjectId.isValid(rawId.trim())) {
    throw new AppError(400, 'Invalid product ID');
  }
  return new ObjectId(rawId.trim());
}

/**
 * Validate add-to-cart request body.
 * @param {unknown} payload
 */
export function validateAddToCartInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }
  return validateCartProductId(payload.productId);
}
