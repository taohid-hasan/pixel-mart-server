import { ObjectId } from 'mongodb';
import { AppError } from '../../utils/AppError.js';
import { validateSectionLimit } from '../products/product.validation.js';

export { validateSectionLimit };

/**
 * Validate seller ObjectId parameter.
 * @param {string} id
 */
export function validateSellerId(id) {
  if (!id || !ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid seller ID');
  }
  return new ObjectId(id);
}
