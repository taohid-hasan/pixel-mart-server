import { sendResponse } from '../../utils/sendResponse.js';
import { validateSectionLimit } from '../products/product.validation.js';
import { getLatestReviews } from './review.service.js';

/**
 * GET /api/reviews/latest - Fetch latest public product reviews.
 */
export async function listLatestReviews(req, res) {
  const limit = validateSectionLimit(req.query, 6, 24);
  const reviews = await getLatestReviews(limit);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Latest reviews fetched successfully',
    data: reviews,
    meta: { total: reviews.length, limit },
  });
}
