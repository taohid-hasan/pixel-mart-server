import { generateSignedUploadParams } from '../../config/cloudinary.js';
import { sendResponse } from '../../utils/sendResponse.js';
import {
  archiveSellerProduct,
  createSellerProduct,
  getFeaturedProducts,
  getPublicProductById,
  getRecentProducts,
  getSellerProductById,
  getTrendingProducts,
  listPublicProducts,
  listSellerProducts,
  updateSellerProduct,
} from './product.service.js';
import {
  validateCreateProductInput,
  validateProductId,
  validatePublicProductQuery,
  validateSectionLimit,
  validateSellerProductQuery,
  validateUpdateProductInput,
  validateUploadSignatureRequest,
} from './product.validation.js';

/**
 * POST /api/seller/products/upload-signature - Validate type/size and issue signed Cloudinary upload params.
 */
export async function createUploadSignature(req, res) {
  const { purpose, fileType, fileSize } = validateUploadSignatureRequest(req.body);
  const signatureData = generateSignedUploadParams({
    purpose,
    sellerId: req.user.id,
  });

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Signed upload parameters generated',
    data: {
      ...signatureData,
      validatedFileType: fileType,
      validatedFileSize: fileSize,
    },
  });
}

/**
 * POST /api/seller/products - Create a new product (pending approval).
 */
export async function createProduct(req, res) {
  const input = validateCreateProductInput(req.body);
  const product = await createSellerProduct(req.user.id, input);

  return sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Product created and submitted for approval',
    data: product,
  });
}

/**
 * GET /api/seller/products - List products belonging to the authenticated seller.
 */
export async function getOwnProducts(req, res) {
  const query = validateSellerProductQuery(req.query);
  const { items, meta } = await listSellerProducts(req.user.id, query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller products fetched successfully',
    data: items,
    meta,
  });
}

/**
 * GET /api/seller/products/:id - View a single seller-owned product (including rejection reason).
 */
export async function getOwnProduct(req, res) {
  const productId = validateProductId(req.params.id);
  const product = await getSellerProductById(productId, req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller product fetched successfully',
    data: product,
  });
}

/**
 * PATCH/PUT /api/seller/products/:id - Update a seller-owned product.
 */
export async function updateOwnProduct(req, res) {
  const productId = validateProductId(req.params.id);
  const updates = validateUpdateProductInput(req.body);
  const product = await updateSellerProduct(productId, req.user.id, updates);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product updated successfully',
    data: product,
  });
}

/**
 * PATCH /api/seller/products/:id/archive or DELETE /api/seller/products/:id - Archive a seller product.
 */
export async function archiveOwnProduct(req, res) {
  const productId = validateProductId(req.params.id);
  const product = await archiveSellerProduct(productId, req.user.id);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product archived successfully',
    data: product,
  });
}

/**
 * GET /api/products - Public approved product catalog with search, filters, sort, and pagination.
 */
export async function browsePublicProducts(req, res) {
  const query = validatePublicProductQuery(req.query);
  const { items, meta } = await listPublicProducts(query);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Products fetched successfully',
    data: items,
    meta,
  });
}

/**
 * GET /api/products/featured - Featured approved products (max 6).
 */
export async function listFeaturedProducts(req, res) {
  const limit = validateSectionLimit(req.query, 6, 6);
  const items = await getFeaturedProducts(limit);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Featured products fetched successfully',
    data: items,
    meta: { total: items.length, limit },
  });
}

/**
 * GET /api/products/trending - Trending approved products.
 */
export async function listTrendingProducts(req, res) {
  const limit = validateSectionLimit(req.query, 6, 24);
  const items = await getTrendingProducts(limit);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Trending products fetched successfully',
    data: items,
    meta: { total: items.length, limit },
  });
}

/**
 * GET /api/products/recent - Recently published approved products.
 */
export async function listRecentProducts(req, res) {
  const limit = validateSectionLimit(req.query, 8, 24);
  const items = await getRecentProducts(limit);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Recent products fetched successfully',
    data: items,
    meta: { total: items.length, limit },
  });
}

/**
 * GET /api/products/:id - Public product details (approved products only).
 */
export async function getPublicProductDetails(req, res) {
  const productId = validateProductId(req.params.id);
  const product = await getPublicProductById(productId);

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product fetched successfully',
    data: product,
  });
}
