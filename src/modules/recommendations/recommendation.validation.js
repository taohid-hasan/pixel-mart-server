import { AppError } from '../../utils/AppError.js';

/**
 * Validate recommendation request body.
 * @param {unknown} payload
 */
export function validateRecommendationInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const rawQuery = payload.query ?? payload.prompt;
  if (typeof rawQuery !== 'string') {
    throw new AppError(400, 'Query must be a non-empty string');
  }

  const query = rawQuery.trim();
  if (query.length < 2 || query.length > 500) {
    throw new AppError(400, 'Query must be between 2 and 500 characters');
  }

  return { query };
}
