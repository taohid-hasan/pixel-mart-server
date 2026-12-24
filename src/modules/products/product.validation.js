import { ObjectId } from 'mongodb';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

const MIME_TO_EXT = {
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/x-rar-compressed': 'rar',
  'application/vnd.rar': 'rar',
  'application/x-7z-compressed': '7z',
  'application/pdf': 'pdf',
  'application/json': 'json',
  'application/epub+zip': 'epub',
  'application/x-tar': 'tar',
  'application/gzip': 'gz',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'image/svg+xml': 'svg',
  'text/html': 'html',
  'text/css': 'css',
  'text/javascript': 'js',
  'application/javascript': 'js',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export const ALLOWED_PRODUCT_FILE_TYPES = new Set([
  'zip',
  'rar',
  '7z',
  'pdf',
  'fig',
  'sketch',
  'psd',
  'ai',
  'svg',
  'eps',
  'pptx',
  'ppt',
  'key',
  'epub',
  'tar',
  'gz',
  'json',
  'html',
  'css',
  'js',
  'ts',
  'md',
  'txt',
  'docx',
  'xlsx',
]);

export const ALLOWED_IMAGE_TYPES = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);

const VALID_SELLER_STATUSES = new Set(['pending', 'approved', 'rejected', 'archived']);
const VALID_UPLOAD_PURPOSES = new Set(['productFile', 'thumbnail', 'previewImage']);

const SORT_ALIASES = {
  price_asc: 'price_asc',
  'price-asc': 'price_asc',
  priceasc: 'price_asc',
  price_desc: 'price_desc',
  'price-desc': 'price_desc',
  pricedesc: 'price_desc',
  newest: 'newest',
  recent: 'newest',
  latest: 'newest',
  best_selling: 'best_selling',
  'best-selling': 'best_selling',
  bestselling: 'best_selling',
  popular: 'best_selling',
};

const DISALLOWED_SELLER_FIELDS = new Set([
  'status',
  'sellerId',
  'rejectionReason',
  'reviewedBy',
  'reviewedAt',
  'archivedAt',
  'salesCount',
  'rating',
  'reviewCount',
  '_id',
  'id',
]);

function validateHttpUrl(value, fieldName) {
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} must be a valid URL string`);
  }
  const trimmed = value.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(400, `${fieldName} must be a valid HTTP/HTTPS URL`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(400, `${fieldName} must be a valid HTTP/HTTPS URL`);
  }
  return trimmed;
}

function validateStringField(value, fieldName, min, max) {
  if (typeof value !== 'string') {
    throw new AppError(400, `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new AppError(400, `${fieldName} must be between ${min} and ${max} characters`);
  }
  return trimmed;
}

function normalizeFileType(rawType, allowedSet, label) {
  if (typeof rawType !== 'string' || !rawType.trim()) {
    throw new AppError(400, `${label} is required`);
  }
  const cleaned = rawType.trim().toLowerCase().replace(/^\./, '');
  const normalized = MIME_TO_EXT[cleaned] || cleaned;
  if (!allowedSet.has(normalized)) {
    throw new AppError(400, `Unsupported ${label}: ${rawType}`);
  }
  return normalized;
}

function validateFileSize(rawSize, maxBytes, label) {
  const size = Number(rawSize);
  if (!Number.isFinite(size) || size <= 0) {
    throw new AppError(400, `${label} must be a positive number in bytes`);
  }
  if (size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(400, `${label} exceeds the maximum allowed size of ${maxMb} MB`);
  }
  return Math.round(size);
}

function validateProductFileKey(rawValue) {
  const key =
    typeof rawValue === 'string'
      ? rawValue.trim()
      : rawValue && typeof rawValue === 'object' && typeof rawValue.key === 'string'
        ? rawValue.key.trim()
        : '';

  if (!key || key.length < 3 || key.length > 300) {
    throw new AppError(400, 'Product file key must be between 3 and 300 characters');
  }
  if (/^https?:\/\//i.test(key)) {
    throw new AppError(400, 'Product file must be stored privately by key, not as a public URL');
  }
  return key;
}

function validatePreviewImages(rawImages) {
  if (!Array.isArray(rawImages)) {
    throw new AppError(400, 'Preview images must be an array of URLs');
  }
  if (rawImages.length > 10) {
    throw new AppError(400, 'Preview images cannot exceed 10 items');
  }
  return rawImages.map((url, idx) => validateHttpUrl(url, `previewImages[${idx}]`));
}

function validateTags(rawTags) {
  if (!Array.isArray(rawTags)) {
    throw new AppError(400, 'Tags must be an array of strings');
  }
  if (rawTags.length > 15) {
    throw new AppError(400, 'Tags cannot exceed 15 items');
  }
  const seen = new Set();
  const normalized = [];
  for (const tag of rawTags) {
    const trimmed = validateStringField(tag, 'tag', 1, 40).toLowerCase();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push(trimmed);
    }
  }
  return normalized;
}

function validatePrice(rawPrice, fieldName) {
  const num = Number(rawPrice);
  if (!Number.isFinite(num) || num < 0 || num > 1_000_000) {
    throw new AppError(400, `${fieldName} must be a valid number between 0 and 1000000`);
  }
  return Math.round(num * 100) / 100;
}

function assertNoDisallowedFields(payload) {
  if ('status' in payload) {
    throw new AppError(400, 'Seller cannot set product approval status');
  }
  for (const key of Object.keys(payload)) {
    if (DISALLOWED_SELLER_FIELDS.has(key)) {
      throw new AppError(400, `Field ${key} cannot be set by seller`);
    }
  }
}

/**
 * Validate signed upload signature request for product files or images.
 * @param {unknown} payload
 */
export function validateUploadSignatureRequest(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const purpose = payload.purpose || 'productFile';
  if (!VALID_UPLOAD_PURPOSES.has(purpose)) {
    throw new AppError(400, 'Upload purpose must be productFile, thumbnail, or previewImage');
  }

  if (purpose === 'productFile') {
    const fileType = normalizeFileType(
      payload.fileType,
      ALLOWED_PRODUCT_FILE_TYPES,
      'product file type'
    );
    const fileSize = validateFileSize(
      payload.fileSize,
      env.maxProductFileSizeBytes,
      'Product file size'
    );
    return { purpose, fileType, fileSize };
  }

  const fileType = normalizeFileType(payload.fileType, ALLOWED_IMAGE_TYPES, 'image file type');
  const fileSize = validateFileSize(payload.fileSize, env.maxImageFileSizeBytes, 'Image file size');
  return { purpose, fileType, fileSize };
}

/**
 * Validate seller product creation payload.
 * @param {unknown} payload
 */
export function validateCreateProductInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  assertNoDisallowedFields(payload);

  const name = validateStringField(payload.name, 'name', 2, 150);
  const category = validateStringField(payload.category, 'category', 1, 100);
  const shortDescription = validateStringField(
    payload.shortDescription,
    'shortDescription',
    5,
    300
  );
  const fullDescription = validateStringField(
    payload.fullDescription,
    'fullDescription',
    10,
    10000
  );
  const thumbnail = validateHttpUrl(payload.thumbnail, 'thumbnail');
  const previewImages =
    payload.previewImages !== undefined ? validatePreviewImages(payload.previewImages) : [];

  const rawFileKey = payload.productFileKey ?? payload.productFile;
  const productFileKey = validateProductFileKey(rawFileKey);

  const price = validatePrice(payload.price, 'price');
  let discountPrice = null;
  if (payload.discountPrice !== undefined && payload.discountPrice !== null) {
    discountPrice = validatePrice(payload.discountPrice, 'discountPrice');
    if (discountPrice >= price) {
      throw new AppError(400, 'discountPrice must be less than price');
    }
  }

  const tags = payload.tags !== undefined ? validateTags(payload.tags) : [];
  const fileType = normalizeFileType(
    payload.fileType,
    ALLOWED_PRODUCT_FILE_TYPES,
    'fileType'
  );
  const fileSize = validateFileSize(
    payload.fileSize,
    env.maxProductFileSizeBytes,
    'fileSize'
  );

  return {
    name,
    category,
    shortDescription,
    fullDescription,
    thumbnail,
    previewImages,
    productFileKey,
    price,
    discountPrice,
    tags,
    fileType,
    fileSize,
  };
}

/**
 * Validate seller product update payload.
 * @param {unknown} payload
 */
export function validateUpdateProductInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  assertNoDisallowedFields(payload);

  const updates = {};

  if ('name' in payload) {
    updates.name = validateStringField(payload.name, 'name', 2, 150);
  }
  if ('category' in payload) {
    updates.category = validateStringField(payload.category, 'category', 1, 100);
  }
  if ('shortDescription' in payload) {
    updates.shortDescription = validateStringField(
      payload.shortDescription,
      'shortDescription',
      5,
      300
    );
  }
  if ('fullDescription' in payload) {
    updates.fullDescription = validateStringField(
      payload.fullDescription,
      'fullDescription',
      10,
      10000
    );
  }
  if ('thumbnail' in payload) {
    updates.thumbnail = validateHttpUrl(payload.thumbnail, 'thumbnail');
  }
  if ('previewImages' in payload) {
    updates.previewImages = validatePreviewImages(payload.previewImages);
  }
  if ('productFileKey' in payload || 'productFile' in payload) {
    updates.productFileKey = validateProductFileKey(
      payload.productFileKey ?? payload.productFile
    );
  }
  if ('price' in payload) {
    updates.price = validatePrice(payload.price, 'price');
  }
  if ('discountPrice' in payload) {
    updates.discountPrice =
      payload.discountPrice === null
        ? null
        : validatePrice(payload.discountPrice, 'discountPrice');
  }
  if ('tags' in payload) {
    updates.tags = validateTags(payload.tags);
  }
  if ('fileType' in payload) {
    updates.fileType = normalizeFileType(
      payload.fileType,
      ALLOWED_PRODUCT_FILE_TYPES,
      'fileType'
    );
  }
  if ('fileSize' in payload) {
    updates.fileSize = validateFileSize(
      payload.fileSize,
      env.maxProductFileSizeBytes,
      'fileSize'
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, 'At least one product field must be provided to update');
  }

  return updates;
}

/**
 * Validate seller product listing query params.
 * @param {Record<string, unknown>} query
 */
export function validateSellerProductQuery(query = {}) {
  const status = typeof query.status === 'string' ? query.status.trim() : undefined;
  if (status && !VALID_SELLER_STATUSES.has(status)) {
    throw new AppError(400, 'Invalid product status filter');
  }

  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
  const search = typeof query.search === 'string' ? query.search.trim() : '';

  return { status, page, limit, search };
}

/**
 * Validate product ObjectId parameter.
 * @param {string} id
 */
export function validateProductId(id) {
  if (!id || !ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid product ID');
  }
  return new ObjectId(id);
}

/**
 * Validate public catalog query parameters (search, filters, sort, pagination).
 * @param {Record<string, unknown>} query
 */
export function validatePublicProductQuery(query = {}) {
  const rawSearch = query.search ?? query.q;
  const search = typeof rawSearch === 'string' ? rawSearch.trim().slice(0, 100) : '';

  const category =
    typeof query.category === 'string' && query.category.trim()
      ? query.category.trim()
      : undefined;

  let minPrice;
  if (query.minPrice !== undefined && query.minPrice !== '') {
    minPrice = Number(query.minPrice);
    if (!Number.isFinite(minPrice) || minPrice < 0) {
      throw new AppError(400, 'minPrice must be a non-negative number');
    }
  }

  let maxPrice;
  if (query.maxPrice !== undefined && query.maxPrice !== '') {
    maxPrice = Number(query.maxPrice);
    if (!Number.isFinite(maxPrice) || maxPrice < 0) {
      throw new AppError(400, 'maxPrice must be a non-negative number');
    }
  }

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new AppError(400, 'minPrice cannot be greater than maxPrice');
  }

  const rawRating = query.rating ?? query.minRating;
  let rating;
  if (rawRating !== undefined && rawRating !== '') {
    rating = Number(rawRating);
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      throw new AppError(400, 'rating must be a number between 0 and 5');
    }
  }

  const rawFileType = typeof query.fileType === 'string' ? query.fileType.trim() : '';
  const fileTypes = rawFileType
    ? rawFileType
        .split(',')
        .map((ft) => ft.trim().toLowerCase().replace(/^\./, ''))
        .filter(Boolean)
    : [];

  let sort = 'newest';
  if (query.sort !== undefined && query.sort !== '') {
    const sortKey = String(query.sort).trim().toLowerCase();
    if (!SORT_ALIASES[sortKey]) {
      throw new AppError(
        400,
        'Invalid sort option. Allowed: price_asc, price_desc, newest, best_selling'
      );
    }
    sort = SORT_ALIASES[sortKey];
  }

  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 12);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 12;

  return {
    search,
    category,
    minPrice,
    maxPrice,
    rating,
    fileTypes,
    sort,
    page,
    limit,
  };
}

/**
 * Validate positive limit query parameter with an upper cap.
 * @param {Record<string, unknown>} query
 * @param {number} [defaultLimit=6]
 * @param {number} [maxLimit=24]
 */
export function validateSectionLimit(query = {}, defaultLimit = 6, maxLimit = 24) {
  if (query.limit === undefined || query.limit === '') {
    return defaultLimit;
  }
  const parsed = Number(query.limit);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(400, 'limit must be a positive integer');
  }
  return Math.min(parsed, maxLimit);
}
