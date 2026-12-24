import { sendResponse } from '../../utils/sendResponse.js';
import { getFeaturedSellers, getPublicSellerProfile } from './seller.service.js';
import { validateSectionLimit, validateSellerId } from './seller.validation.js';

/**
 * GET /api/sellers/featured - Public list of featured sellers.
 */
export async function listFeaturedSellers(req, res) {
  const limit = validateSectionLimit(req.query, 6, 24);
  const sellers = await getFeaturedSellers(limit);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Featured sellers fetched successfully',
    data: sellers,
    meta: { total: sellers.length, limit },
  });
}

/**
 * GET /api/sellers/:id - Public seller profile and their approved products.
 */
export async function getSellerProfile(req, res) {
  const sellerId = validateSellerId(req.params.id);
  const { seller, products } = await getPublicSellerProfile(sellerId);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller profile fetched successfully',
    data: {
      seller,
      products,
    },
    meta: { totalProducts: products.length },
  });
}
