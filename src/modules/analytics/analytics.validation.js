import { AppError } from '../../utils/AppError.js';

/**
 * Validate optional analytics limit query parameter.
 * @param {Record<string, unknown>} query
 * @param {number} [defaultLimit=10]
 * @param {number} [maxLimit=50]
 */
export function validateAnalyticsQuery(query = {}, defaultLimit = 10, maxLimit = 50) {
  let limit = defaultLimit;
  if (query.limit !== undefined && query.limit !== '') {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new AppError(400, 'limit must be a positive integer');
    }
    limit = Math.min(parsed, maxLimit);
  }

  let months = 12;
  if (query.months !== undefined && query.months !== '') {
    const parsedMonths = Number(query.months);
    if (!Number.isInteger(parsedMonths) || parsedMonths <= 0 || parsedMonths > 36) {
      throw new AppError(400, 'months must be an integer between 1 and 36');
    }
    months = parsedMonths;
  }

  return { limit, months };
}
