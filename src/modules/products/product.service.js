import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const COLLECTION = 'products';
const CATEGORIES_COLLECTION = 'categories';

const IMPORTANT_PRODUCT_FIELDS = [
  'name',
  'categoryId',
  'shortDescription',
  'fullDescription',
  'thumbnail',
  'previewImages',
  'productFileKey',
  'price',
  'discountPrice',
  'fileType',
  'fileSize',
];

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Public-safe product projection (never exposes private file key or rejection reason).
 * @param {Record<string, any>} doc
 */
export function formatPublicProduct(doc) {
  return {
    id: String(doc._id),
    sellerId: String(doc.sellerId),
    name: doc.name,
    category: doc.category
      ? {
          id: String(doc.category.id),
          name: doc.category.name,
          slug: doc.category.slug,
        }
      : {
          id: String(doc.categoryId),
          name: doc.categoryName ?? '',
          slug: doc.categorySlug ?? '',
        },
    shortDescription: doc.shortDescription,
    fullDescription: doc.fullDescription,
    thumbnail: doc.thumbnail,
    previewImages: Array.isArray(doc.previewImages) ? doc.previewImages : [],
    price: doc.price,
    discountPrice: doc.discountPrice ?? null,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    status: doc.status,
    salesCount: doc.salesCount ?? 0,
    rating: doc.rating ?? 0,
    reviewCount: doc.reviewCount ?? 0,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * Seller-owner product projection (includes rejection reason and file presence flag, never raw key).
 * @param {Record<string, any>} doc
 */
export function formatSellerProduct(doc) {
  return {
    ...formatPublicProduct(doc),
    hasProductFile: Boolean(doc.productFileKey),
    rejectionReason: doc.rejectionReason ?? null,
    reviewedAt: doc.reviewedAt ?? null,
    archivedAt: doc.archivedAt ?? null,
  };
}

async function resolveActiveCategory(categoryIdentifier, db) {
  const categories = db.collection(CATEGORIES_COLLECTION);
  const filter = ObjectId.isValid(categoryIdentifier)
    ? { _id: new ObjectId(categoryIdentifier), active: true }
    : { slug: categoryIdentifier.toLowerCase(), active: true };

  const category = await categories.findOne(filter);
  if (!category) {
    throw new AppError(400, 'Selected category does not exist or is inactive');
  }

  return {
    id: category._id,
    name: category.name,
    slug: category.slug,
  };
}

async function findOwnedProductOrThrow(productId, sellerId, db) {
  const product = await db.collection(COLLECTION).findOne({ _id: productId });
  if (!product) {
    throw new AppError(404, 'Product not found');
  }
  if (String(product.sellerId) !== String(toObjectIdOrValue(sellerId))) {
    throw new AppError(403, 'Forbidden: you do not own this product');
  }
  return product;
}

/**
 * Create a new seller product in pending moderation status.
 * @param {string} sellerId
 * @param {Record<string, any>} input
 * @param {import('mongodb').Db | null} [database]
 */
export async function createSellerProduct(sellerId, input, database = null) {
  const db = database || (await connectDB());
  const category = await resolveActiveCategory(input.category, db);
  const now = new Date();

  const doc = {
    _id: new ObjectId(),
    sellerId: toObjectIdOrValue(sellerId),
    name: input.name,
    categoryId: category.id,
    category,
    shortDescription: input.shortDescription,
    fullDescription: input.fullDescription,
    thumbnail: input.thumbnail,
    previewImages: input.previewImages,
    productFileKey: input.productFileKey,
    price: input.price,
    discountPrice: input.discountPrice,
    tags: input.tags,
    fileType: input.fileType,
    fileSize: input.fileSize,
    status: 'pending',
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    archivedAt: null,
    salesCount: 0,
    rating: 0,
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(COLLECTION).insertOne(doc);
  return formatSellerProduct(doc);
}

/**
 * List products owned by the authenticated seller.
 * @param {string} sellerId
 * @param {{ status?: string, page: number, limit: number, search: string }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listSellerProducts(sellerId, query, database = null) {
  const db = database || (await connectDB());
  const products = db.collection(COLLECTION);

  const filter = { sellerId: toObjectIdOrValue(sellerId) };
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [{ name: regex }, { shortDescription: regex }, { tags: regex }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    products
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    products.countDocuments(filter),
  ]);

  return {
    items: docs.map(formatSellerProduct),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * View a single product owned by the authenticated seller (includes rejection reason).
 * @param {ObjectId} productId
 * @param {string} sellerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getSellerProductById(productId, sellerId, database = null) {
  const db = database || (await connectDB());
  const product = await findOwnedProductOrThrow(productId, sellerId, db);
  return formatSellerProduct(product);
}

/**
 * Update a seller's product; important edits or updates to rejected products reset status to pending.
 * @param {ObjectId} productId
 * @param {string} sellerId
 * @param {Record<string, any>} rawUpdates
 * @param {import('mongodb').Db | null} [database]
 */
export async function updateSellerProduct(
  productId,
  sellerId,
  rawUpdates,
  database = null
) {
  const db = database || (await connectDB());
  const existing = await findOwnedProductOrThrow(productId, sellerId, db);

  if (existing.status === 'archived') {
    throw new AppError(400, 'Archived products cannot be edited');
  }

  const updates = { ...rawUpdates };
  if ('category' in updates) {
    const category = await resolveActiveCategory(updates.category, db);
    updates.categoryId = category.id;
    updates.category = category;
  }

  const effectivePrice = 'price' in updates ? updates.price : existing.price;
  const effectiveDiscount =
    'discountPrice' in updates ? updates.discountPrice : existing.discountPrice;

  if (effectiveDiscount !== null && effectiveDiscount !== undefined) {
    if (effectiveDiscount >= effectivePrice) {
      throw new AppError(400, 'discountPrice must be less than price');
    }
  }

  const hasImportantEdit = IMPORTANT_PRODUCT_FIELDS.some((field) => field in updates);
  const shouldResetToPending =
    existing.status === 'rejected' ||
    (existing.status === 'approved' && hasImportantEdit);

  if (shouldResetToPending) {
    updates.status = 'pending';
    updates.rejectionReason = null;
    updates.reviewedBy = null;
    updates.reviewedAt = null;
  }

  updates.updatedAt = new Date();

  const updated = await db
    .collection(COLLECTION)
    .findOneAndUpdate(
      { _id: productId },
      { $set: updates },
      { returnDocument: 'after' }
    );

  return formatSellerProduct(updated);
}

/**
 * Archive a seller's product so it is no longer publicly listed.
 * @param {ObjectId} productId
 * @param {string} sellerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function archiveSellerProduct(productId, sellerId, database = null) {
  const db = database || (await connectDB());
  const existing = await findOwnedProductOrThrow(productId, sellerId, db);

  if (existing.status === 'archived') {
    throw new AppError(409, 'Product is already archived');
  }

  const now = new Date();
  const updated = await db
    .collection(COLLECTION)
    .findOneAndUpdate(
      { _id: productId },
      {
        $set: {
          status: 'archived',
          archivedAt: now,
          updatedAt: now,
        },
      },
      { returnDocument: 'after' }
    );

  return formatSellerProduct(updated);
}
