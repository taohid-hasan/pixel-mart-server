import { sendResponse } from '../../utils/sendResponse.js';
import {
  getAdminAnalytics,
  getBuyerAnalytics,
  getSellerAnalytics,
} from './analytics.service.js';
import { validateAnalyticsQuery } from './analytics.validation.js';

/**
 * GET /api/buyer/analytics or /api/analytics/buyer
 */
export async function fetchBuyerAnalytics(req, res) {
  const query = validateAnalyticsQuery(req.query, 10, 50);
  const data = await getBuyerAnalytics(req.user.id, query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Buyer analytics fetched successfully',
    data,
  });
}

/**
 * GET /api/seller/analytics or /api/analytics/seller
 */
export async function fetchSellerAnalytics(req, res) {
  const query = validateAnalyticsQuery(req.query, 10, 50);
  const data = await getSellerAnalytics(req.user.id, query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller analytics fetched successfully',
    data,
  });
}

/**
 * GET /api/admin/analytics or /api/analytics/admin
 */
export async function fetchAdminAnalytics(req, res) {
  const query = validateAnalyticsQuery(req.query, 10, 50);
  const data = await getAdminAnalytics(query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Admin analytics fetched successfully',
    data,
  });
}
