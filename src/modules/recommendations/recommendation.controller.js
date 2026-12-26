import { sendResponse } from '../../utils/sendResponse.js';
import { getProductRecommendations } from './recommendation.service.js';
import { validateRecommendationInput } from './recommendation.validation.js';

/**
 * POST /api/recommendations - Return up to 4 AI-selected approved products with explanations.
 */
export async function recommendProducts(req, res) {
  const { query } = validateRecommendationInput(req.body);
  const { items, meta } = await getProductRecommendations(query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: items.length
      ? 'Recommendations generated successfully'
      : 'No matching approved products found',
    data: items,
    meta,
  });
}
