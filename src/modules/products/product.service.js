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
    isFeatured: Boolean(doc.isFeatured),
    salesCount: doc.salesCount ?? 0,
    rating: doc.rating ?? 0,
    reviewCount: doc.reviewCount ?? 0,
    ...(doc.creator ? { creator: doc.creator } : {}),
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
 * Enrich product documents with safe public creator metadata (`id`, `name`, `image`, `storeName`).
 * @param {Array<Record<string, any>>} docs
 * @param {import('mongodb').Db} db
 */
export async function enrichProductsWithCreator(docs, db) {
  if (!docs.length) {
    return [];
  }

  const sellerIds = [];
  const seen = new Set();
  for (const doc of docs) {
    const key = String(doc.sellerId);
    if (!seen.has(key)) {
      seen.add(key);
      sellerIds.push(toObjectIdOrValue(doc.sellerId));
    }
  }

  const [users, applications] = await Promise.all([
    db
      .collection('user')
      .find({ _id: { $in: sellerIds } })
      .toArray(),
    db
      .collection('seller_applications')
      .find({ userId: { $in: sellerIds }, status: 'approved' })
      .toArray(),
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const storeMap = new Map(applications.map((a) => [String(a.userId), a.storeName]));

  return docs.map((doc) => {
    const sellerKey = String(doc.sellerId);
    const user = userMap.get(sellerKey);
    const creator = user
      ? {
          id: sellerKey,
          name: user.name ?? '',
          image: user.image ?? null,
          storeName: storeMap.get(sellerKey) ?? null,
        }
      : {
          id: sellerKey,
          name: doc.sellerName ?? '',
          image: null,
          storeName: storeMap.get(sellerKey) ?? null,
        };

    return formatPublicProduct({ ...doc, creator });
  });
}

async function findMatchingSellerIds(searchRegex, db) {
  const [matchingUsers, matchingApps] = await Promise.all([
    db
      .collection('user')
      .find({ role: 'seller', status: 'active', name: searchRegex })
      .toArray(),
    db
      .collection('seller_applications')
      .find({ status: 'approved', storeName: searchRegex })
      .toArray(),
  ]);

  const ids = [];
  const seen = new Set();
  for (const user of matchingUsers) {
    const key = String(user._id);
    if (!seen.has(key)) {
      seen.add(key);
      ids.push(user._id);
    }
  }
  for (const app of matchingApps) {
    const key = String(app.userId);
    if (!seen.has(key)) {
      seen.add(key);
      ids.push(app.userId);
    }
  }
  return ids;
}

/**
 * List approved products with combined search, filters, sorting, and pagination.
 * @param {ReturnType<import('./product.validation.js').validatePublicProductQuery>} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listPublicProducts(query, database = null) {
  const db = database || (await connectDB());
  const products = db.collection(COLLECTION);

  const andConditions = [{ status: 'approved' }];

  if (query.category) {
    if (ObjectId.isValid(query.category)) {
      andConditions.push({ categoryId: new ObjectId(query.category) });
    } else {
      andConditions.push({ 'category.slug': query.category.toLowerCase() });
    }
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const range = {};
    if (query.minPrice !== undefined) range.$gte = query.minPrice;
    if (query.maxPrice !== undefined) range.$lte = query.maxPrice;

    andConditions.push({
      $or: [
        { discountPrice: { $ne: null, ...range } },
        { discountPrice: null, price: range },
      ],
    });
  }

  if (query.rating !== undefined) {
    andConditions.push({ rating: { $gte: query.rating } });
  }

  if (query.fileTypes?.length) {
    andConditions.push({
      fileType:
        query.fileTypes.length === 1 ? query.fileTypes[0] : { $in: query.fileTypes },
    });
  }

  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    const sellerIds = await findMatchingSellerIds(regex, db);
    const searchOr = [
      { name: regex },
      { shortDescription: regex },
      { fullDescription: regex },
      { tags: regex },
      { fileType: regex },
    ];
    if (sellerIds.length > 0) {
      searchOr.push({ sellerId: { $in: sellerIds } });
    }
    andConditions.push({ $or: searchOr });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const skip = (query.page - 1) * query.limit;

  let docsPromise;
  if (query.sort === 'price_asc' || query.sort === 'price_desc') {
    const dir = query.sort === 'price_asc' ? 1 : -1;
    docsPromise = products
      .aggregate([
        { $match: filter },
        { $addFields: { effectivePrice: { $ifNull: ['$discountPrice', '$price'] } } },
        { $sort: { effectivePrice: dir, createdAt: -1 } },
        { $skip: skip },
        { $limit: query.limit },
      ])
      .toArray();
  } else {
    const sortSpec =
      query.sort === 'best_selling'
        ? { salesCount: -1, rating: -1, createdAt: -1 }
        : { createdAt: -1 };
    docsPromise = products
      .find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(query.limit)
      .toArray();
  }

  const [docs, total] = await Promise.all([
    docsPromise,
    products.countDocuments(filter),
  ]);

  const items = await enrichProductsWithCreator(docs, db);

  return {
    items,
    meta: {
      total,
      page: query.page,
      totalPages: Math.ceil(total / query.limit),
      limit: query.limit,
    },
  };
}

/**
 * Get public details for a single approved product.
 * @param {ObjectId} productId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getPublicProductById(productId, database = null) {
  const db = database || (await connectDB());
  const product = await db
    .collection(COLLECTION)
    .findOne({ _id: productId, status: 'approved' });

  if (!product) {
    throw new AppError(404, 'Product not found');
  }

  const [enriched] = await enrichProductsWithCreator([product], db);
  return enriched;
}

async function listApprovedSection(sortSpec, limit, database = null) {
  const db = database || (await connectDB());
  const docs = await db
    .collection(COLLECTION)
    .find({ status: 'approved' })
    .sort(sortSpec)
    .limit(limit)
    .toArray();

  return enrichProductsWithCreator(docs, db);
}

/**
 * Get featured approved products (hard-capped at 6).
 * @param {number} [limit=6]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getFeaturedProducts(limit = 6, database = null) {
  return listApprovedSection(
    { isFeatured: -1, rating: -1, salesCount: -1, createdAt: -1 },
    Math.min(limit, 6),
    database
  );
}

/**
 * Get trending approved products ordered by sales and engagement.
 * @param {number} [limit=6]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getTrendingProducts(limit = 6, database = null) {
  return listApprovedSection(
    { salesCount: -1, rating: -1, reviewCount: -1, createdAt: -1 },
    limit,
    database
  );
}

/**
 * Get most recently created approved products.
 * @param {number} [limit=8]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getRecentProducts(limit = 8, database = null) {
  return listApprovedSection({ createdAt: -1 }, limit, database);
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
