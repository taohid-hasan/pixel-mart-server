import { sendResponse } from '../../utils/sendResponse.js';
import {
  createSellerApplication,
  getUserApplications,
  listSellerApplications,
  reviewSellerApplication,
} from './sellerApplication.service.js';
import {
  validateApplicationListQuery,
  validateObjectId,
  validateReviewPayload,
  validateSellerApplicationInput,
} from './sellerApplication.validation.js';

/**
 * POST /api/seller-applications - Buyer submits a seller application.
 */
export async function submitApplication(req, res) {
  const input = validateSellerApplicationInput(req.body);
  const application = await createSellerApplication(req.user, input);

  return sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Seller application submitted successfully',
    data: application,
  });
}

/**
 * GET /api/seller-applications/me - Authenticated applicant checks own application status.
 */
export async function getMyApplicationStatus(req, res) {
  const { latest, applications } = await getUserApplications(req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: latest
      ? 'Seller application fetched successfully'
      : 'No seller application found',
    data: latest,
    meta: {
      total: applications.length,
      applications,
    },
  });
}

/**
 * GET /api/seller-applications - Admin lists seller applications.
 */
export async function listApplications(req, res) {
  const query = validateApplicationListQuery(req.query);
  const { items, meta } = await listSellerApplications(query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller applications fetched successfully',
    data: items,
    meta,
  });
}

async function handleReview(req, res, forcedStatus) {
  const applicationId = validateObjectId(req.params.id);
  const review = validateReviewPayload(req.body, forcedStatus);
  const updated = await reviewSellerApplication(applicationId, review, req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: `Seller application ${review.status}`,
    data: updated,
  });
}

/**
 * PATCH /api/seller-applications/:id/approve - Admin approves application and promotes buyer to seller.
 */
export async function approveApplication(req, res) {
  return handleReview(req, res, 'approved');
}

/**
 * PATCH /api/seller-applications/:id/reject - Admin rejects application.
 */
export async function rejectApplication(req, res) {
  return handleReview(req, res, 'rejected');
}

/**
 * PATCH /api/seller-applications/:id - Admin reviews application with explicit status.
 */
export async function reviewApplication(req, res) {
  return handleReview(req, res);
}
