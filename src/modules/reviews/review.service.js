import { connectDB } from '../../config/db.js';

const COLLECTION = 'reviews';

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
      .collection('products')
      .find({ _id: { $in: productIds }, status: 'approved' })
      .toArray(),
    db
      .collection('user')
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

    const reviewerId = review.buyerId ?? review.userId;
    const reviewer = userMap.get(String(reviewerId));

    formatted.push({
      id: String(review._id),
      productId: String(review.productId),
      rating: review.rating,
      comment: review.comment ?? '',
      product: {
        id: String(product._id),
        name: product.name,
        thumbnail: product.thumbnail,
      },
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
    });

    if (formatted.length >= limit) {
      break;
    }
  }

  return formatted;
}
