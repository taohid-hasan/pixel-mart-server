import { sendResponse } from '../../utils/sendResponse.js';
import { getActiveCategories } from './category.service.js';

/**
 * GET /api/categories - Return active categories for public browsing and product filtering.
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 */
export async function listActiveCategories(_req, res) {
  const categories = await getActiveCategories();

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Active categories fetched successfully',
    data: categories,
    meta: { total: categories.length },
  });
}
