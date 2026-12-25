import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const COLLECTION = 'reviews';
const PRODUCTS_COLLECTION = 'products';
const ORDERS_COLLECTION = 'orders';
const USERS_COLLECTION = 'user';
const MODERATION_COLLECTION = 'review_moderations';
const PAID_ORDER_STATUSES = ['paid', 'completed'];

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function formatReview(review, product, reviewer) {
  const reviewerId = review.buyerId ?? review.userId;
  return {
    id: String(review._id),
    productId: String(review.productId),
    sellerId: review.sellerId ? String(review.sellerId) : null,
    buyerId: String(reviewerId ?? ''),
    rating: review.rating,
    comment: review.comment ?? '',
    product: product
      ? {
          id: String(product._id),
          name: product.name,
          thumbnail: product.thumbnail ?? null,
        }
      : null,
    reviewer: reviewer
      ? {
          id: String(reviewer._id),
          name: reviewer.name ?? '',
          image: reviewer.image ?? null,
        }
      : {
          id: String(reviewerId ?? ''),
          name: 'Anonymous',
          image: null,
        },
    createdAt: review.createdAt ?? null,
    updatedAt: review.updatedAt ?? null,
  };
}

async function hydrateReviews(docs, db) {
  if (!docs.length) {
    return [];
  }

  const productIds = docs.map((r) => r.productId).filter(Boolean);
  const reviewerIds = docs.map((r) => r.buyerId ?? r.userId).filter(Boolean);

  const [products, users] = await Promise.all([
    db.collection(PRODUCTS_COLLECTION).find({ _id: { $in: productIds } }).toArray(),
    db.collection(USERS_COLLECTION).find({ _id: { $in: reviewerIds } }).toArray(),
  ]);

  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return docs.map((doc) => {
    const product = productMap.get(String(doc.productId)) ?? null;
    const reviewer = userMap.get(String(doc.buyerId ?? doc.userId)) ?? null;
    return formatReview(doc, product, reviewer);
  });
}

/**
 * Recalculate and persist a product's average rating and review count.
 * @param {ObjectId} productId
 * @param {import('mongodb').Db} db
 */
export async function recalculateProductRating(productId, db) {
  const productReviews = await db
    .collection(COLLECTION)
    .find({ productId })
    .toArray();

  const reviewCount = productReviews.length;
  const ratingSum = productReviews.reduce(
    (sum, item) => sum + (Number(item.rating) || 0),
    0
  );
  const averageRating =
    reviewCount > 0 ? Math.round((ratingSum / reviewCount) * 10) / 10 : 0;

  await db.collection(PRODUCTS_COLLECTION).updateOne(
    { _id: productId },
    {
      $set: {
        rating: averageRating,
        reviewCount,
        updatedAt: new Date(),
      },
    }
  );

  return { rating: averageRating, reviewCount };
}

/**
 * Create a review for a purchased product (paid buyers only, one per product).
 * @param {string} buyerId
 * @param {{ productId: ObjectId, rating: number, comment: string }} input
 * @param {import('mongodb').Db | null} [database]
 */
export async function createBuyerReview(buyerId, input, database = null) {
  const db = database || (await connectDB());
  const buyerObjectId = toObjectIdOrValue(buyerId);
  const { productId, rating, comment } = input;

  const product = await db
    .collection(PRODUCTS_COLLECTION)
    .findOne({ _id: productId });

  if (!product) {
    throw new AppError(404, 'Product not found');
  }

  if (String(product.sellerId) === String(buyerObjectId)) {
    throw new AppError(403, 'Sellers cannot review their own products');
  }

  const paidOrder = await db.collection(ORDERS_COLLECTION).findOne({
    buyerId: buyerObjectId,
    status: { $in: PAID_ORDER_STATUSES },
    'items.productId': productId,
  });

  if (!paidOrder) {
    throw new AppError(
      403,
      'Only buyers who purchased this product can submit a review'
    );
  }

  const existingReview = await db.collection(COLLECTION).findOne({
    productId,
    buyerId: buyerObjectId,
  });

  if (existingReview) {
    throw new AppError(409, 'You have already reviewed this product');
  }

  const now = new Date();
  const doc = {
    _id: new ObjectId(),
    productId,
    sellerId: toObjectIdOrValue(product.sellerId),
    buyerId: buyerObjectId,
    orderId: paidOrder._id,
    rating,
    comment,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(COLLECTION).insertOne(doc);
  await recalculateProductRating(productId, db);

  const [formatted] = await hydrateReviews([doc], db);
  return formatted;
}

/**
 * Update a buyer's own review and recalculate product average rating.
 * @param {ObjectId} reviewId
 * @param {string} buyerId
 * @param {{ rating?: number, comment?: string }} updates
 * @param {import('mongodb').Db | null} [database]
 */
export async function updateBuyerReview(
  reviewId,
  buyerId,
  updates,
  database = null
) {
  const db = database || (await connectDB());
  const reviews = db.collection(COLLECTION);
  const buyerObjectId = toObjectIdOrValue(buyerId);

  const existing = await reviews.findOne({ _id: reviewId });
  if (!existing) {
    throw new AppError(404, 'Review not found');
  }

  if (String(existing.buyerId) !== String(buyerObjectId)) {
    throw new AppError(403, 'Forbidden: you can only edit your own reviews');
  }

  const updated = await reviews.findOneAndUpdate(
    { _id: reviewId },
    {
      $set: {
        ...updates,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  await recalculateProductRating(existing.productId, db);
  const [formatted] = await hydrateReviews([updated], db);
  return formatted;
}

/**
 * Delete a buyer's own review and recalculate product average rating.
 * @param {ObjectId} reviewId
 * @param {string} buyerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function deleteBuyerReview(reviewId, buyerId, database = null) {
  const db = database || (await connectDB());
  const reviews = db.collection(COLLECTION);
  const buyerObjectId = toObjectIdOrValue(buyerId);

  const existing = await reviews.findOne({ _id: reviewId });
  if (!existing) {
    throw new AppError(404, 'Review not found');
  }

  if (String(existing.buyerId) !== String(buyerObjectId)) {
    throw new AppError(403, 'Forbidden: you can only delete your own reviews');
  }

  await reviews.deleteOne({ _id: reviewId });
  const ratingStats = await recalculateProductRating(existing.productId, db);

  return {
    deletedReviewId: String(reviewId),
    productId: String(existing.productId),
    ...ratingStats,
  };
}

/**
 * List reviews for products owned by the authenticated seller, filtered by productId and rating.
 * @param {string} sellerId
 * @param {{ productId?: ObjectId, rating?: number, page: number, limit: number }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listSellerReviews(sellerId, query, database = null) {
  const db = database || (await connectDB());
  const sellerObjectId = toObjectIdOrValue(sellerId);

  const sellerProducts = await db
    .collection(PRODUCTS_COLLECTION)
    .find({ sellerId: sellerObjectId })
    .toArray();
  const sellerProductIds = sellerProducts.map((p) => p._id);

  if (query.productId) {
    const owned = sellerProductIds.some(
      (id) => String(id) === String(query.productId)
    );
    if (!owned) {
      const target = await db
        .collection(PRODUCTS_COLLECTION)
        .findOne({ _id: query.productId });
      if (!target) {
        throw new AppError(404, 'Product not found');
      }
      throw new AppError(403, 'Forbidden: you do not own this product');
    }
  }

  const filter = {
    productId: query.productId ? query.productId : { $in: sellerProductIds },
  };
  if (query.rating !== undefined) {
    filter.rating = query.rating;
  }

  const reviewsCol = db.collection(COLLECTION);
  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    sellerProductIds.length || query.productId
      ? reviewsCol
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(query.limit)
          .toArray()
      : [],
    sellerProductIds.length || query.productId
      ? reviewsCol.countDocuments(filter)
      : 0,
  ]);

  const items = await hydrateReviews(docs, db);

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
 * Admin moderation removal of a review with required moderation reason and rating recalculation.
 * @param {ObjectId} reviewId
 * @param {string} adminId
 * @param {string} reason
 * @param {import('mongodb').Db | null} [database]
 */
export async function adminDeleteReview(
  reviewId,
  adminId,
  reason,
  database = null
) {
  const db = database || (await connectDB());
  const reviewsCol = db.collection(COLLECTION);

  const existing = await reviewsCol.findOne({ _id: reviewId });
  if (!existing) {
    throw new AppError(404, 'Review not found');
  }

  const now = new Date();
  await db.collection(MODERATION_COLLECTION).insertOne({
    _id: new ObjectId(),
    reviewId,
    productId: existing.productId,
    buyerId: existing.buyerId,
    adminId: toObjectIdOrValue(adminId),
    reason,
    deletedReview: {
      rating: existing.rating,
      comment: existing.comment ?? '',
      createdAt: existing.createdAt ?? null,
    },
    moderatedAt: now,
  });

  await reviewsCol.deleteOne({ _id: reviewId });
  const ratingStats = await recalculateProductRating(existing.productId, db);

  return {
    deletedReviewId: String(reviewId),
    productId: String(existing.productId),
    reason,
    moderatedAt: now,
    ...ratingStats,
  };
}

/**
 * Admin paginated list of reviews across all products with optional rating, product, and search filters.
 * @param {{ productId?: ObjectId, rating?: number, search: string, page: number, limit: number }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listAdminReviews(query, database = null) {
  const db = database || (await connectDB());
  const reviewsCol = db.collection(COLLECTION);

  const filter = {};
  if (query.productId) {
    filter.productId = query.productId;
  }
  if (query.rating !== undefined) {
    filter.rating = query.rating;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.comment = regex;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    reviewsCol
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    reviewsCol.countDocuments(filter),
  ]);

  const items = await hydrateReviews(docs, db);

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
 * Get public reviews for an approved product.
 * @param {ObjectId} productId
 * @param {{ page: number, limit: number }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function getProductReviews(productId, query, database = null) {
  const db = database || (await connectDB());
  const product = await db
    .collection(PRODUCTS_COLLECTION)
    .findOne({ _id: productId, status: 'approved' });

  if (!product) {
    throw new AppError(404, 'Product not found');
  }

  const reviewsCol = db.collection(COLLECTION);
  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    reviewsCol
      .find({ productId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    reviewsCol.countDocuments({ productId }),
  ]);

  const items = await hydrateReviews(docs, db);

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
 * Get latest public reviews belonging to approved products only.
 * @param {number} [limit=6]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getLatestReviews(limit = 6, database = null) {
  const db = database || (await connectDB());

  const candidateDocs = await db
    .collection(COLLECTION)
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit * 3)
    .toArray();

  if (!candidateDocs.length) {
    return [];
  }

  const productIds = candidateDocs.map((r) => r.productId).filter(Boolean);
  const reviewerIds = candidateDocs
    .map((r) => r.buyerId ?? r.userId)
    .filter(Boolean);

  const [approvedProducts, users] = await Promise.all([
    db
      .collection(PRODUCTS_COLLECTION)
      .find({ _id: { $in: productIds }, status: 'approved' })
      .toArray(),
    db
      .collection(USERS_COLLECTION)
      .find({ _id: { $in: reviewerIds } })
      .toArray(),
  ]);

  const productMap = new Map(approvedProducts.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const formatted = [];
  for (const review of candidateDocs) {
    const product = productMap.get(String(review.productId));
    if (!product) {
      continue;
    }

    const reviewer = userMap.get(String(review.buyerId ?? review.userId)) ?? null;
    formatted.push(formatReview(review, product, reviewer));

    if (formatted.length >= limit) {
      break;
    }
  }

  return formatted;
}
