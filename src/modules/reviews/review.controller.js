import { sendResponse } from '../../utils/sendResponse.js';
import { validateSectionLimit } from '../products/product.validation.js';
import {
  adminDeleteReview,
  createBuyerReview,
  deleteBuyerReview,
  getLatestReviews,
  getProductReviews,
  listAdminReviews,
  listSellerReviews,
  updateBuyerReview,
} from './review.service.js';
import {
  validateAdminReviewQuery,
  validateCreateReviewInput,
  validateModerationReasonInput,
  validateProductReviewQuery,
  validateReviewObjectId,
  validateSellerReviewQuery,
  validateUpdateReviewInput,
} from './review.validation.js';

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

/**
 * GET /api/reviews/product/:productId - Fetch public reviews for an approved product.
 */
export async function listProductReviews(req, res) {
  const productId = validateReviewObjectId(req.params.productId, 'product ID');
  const query = validateProductReviewQuery(req.query);
  const { items, meta } = await getProductReviews(productId, query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product reviews fetched successfully',
    data: items,
    meta,
  });
}

/**
 * POST /api/reviews - Paid buyer creates a single review for a purchased product.
 */
export async function createReview(req, res) {
  const input = validateCreateReviewInput(req.body);
  const review = await createBuyerReview(req.user.id, input);

  return sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Review submitted successfully',
    data: review,
  });
}

/**
 * PATCH/PUT /api/reviews/:id - Review owner updates their review.
 */
export async function updateReview(req, res) {
  const reviewId = validateReviewObjectId(req.params.id, 'review ID');
  const updates = validateUpdateReviewInput(req.body);
  const review = await updateBuyerReview(reviewId, req.user.id, updates);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review updated successfully',
    data: review,
  });
}

/**
 * DELETE /api/reviews/:id - Review owner deletes their review.
 */
export async function deleteReview(req, res) {
  const reviewId = validateReviewObjectId(req.params.id, 'review ID');
  const result = await deleteBuyerReview(reviewId, req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review deleted successfully',
    data: result,
  });
}

/**
 * GET /api/seller/reviews - Seller lists reviews on own products with product and rating filters.
 */
export async function getSellerReviews(req, res) {
  const query = validateSellerReviewQuery(req.query);
  const { items, meta } = await listSellerReviews(req.user.id, query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller reviews fetched successfully',
    data: items,
    meta,
  });
}

/**
 * GET /api/admin/reviews - Admin lists all reviews with pagination and filters.
 */
export async function getAdminReviews(req, res) {
  const query = validateAdminReviewQuery(req.query);
  const { items, meta } = await listAdminReviews(query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reviews fetched successfully',
    data: items,
    meta,
  });
}

/**
 * DELETE /api/admin/reviews/:id - Admin removes a review with a required moderation reason.
 */
export async function moderateDeleteReview(req, res) {
  const reviewId = validateReviewObjectId(req.params.id, 'review ID');
  const { reason } = validateModerationReasonInput(req.body);
  const result = await adminDeleteReview(reviewId, req.user.id, reason);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review removed by moderator',
    data: result,
  });
}
