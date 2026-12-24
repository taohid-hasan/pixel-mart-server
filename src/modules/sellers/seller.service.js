import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { formatPublicProduct } from '../products/product.service.js';

function computeSellerStats(approvedProducts) {
  let totalSales = 0;
  let weightedRatingSum = 0;
  let totalReviews = 0;
  let ratedProductsCount = 0;
  let simpleRatingSum = 0;

  for (const product of approvedProducts) {
    totalSales += product.salesCount ?? 0;
    const revCount = product.reviewCount ?? 0;
    const rating = product.rating ?? 0;
    if (revCount > 0) {
      weightedRatingSum += rating * revCount;
      totalReviews += revCount;
    } else if (rating > 0) {
      simpleRatingSum += rating;
      ratedProductsCount += 1;
    }
  }

  const rawAvg =
    totalReviews > 0
      ? weightedRatingSum / totalReviews
      : ratedProductsCount > 0
        ? simpleRatingSum / ratedProductsCount
        : 0;

  return {
    approvedProductsCount: approvedProducts.length,
    totalSales,
    averageRating: Math.round(rawAvg * 10) / 10,
  };
}

function formatPublicSeller(user, application, stats) {
  return {
    id: String(user._id),
    name: user.name ?? '',
    image: user.image ?? null,
    bio: user.bio ?? null,
    storeName: application?.storeName ?? user.name ?? '',
    storeDescription: application?.storeDescription ?? user.bio ?? null,
    approvedProductsCount: stats.approvedProductsCount,
    totalSales: stats.totalSales,
    averageRating: stats.averageRating,
    joinedAt: user.createdAt ?? null,
  };
}

/**
 * List featured active sellers ranked by approved product sales, rating, and catalog size.
 * @param {number} [limit=6]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getFeaturedSellers(limit = 6, database = null) {
  const db = database || (await connectDB());

  const [sellers, approvedProducts, approvedApps] = await Promise.all([
    db.collection('user').find({ role: 'seller', status: 'active' }).toArray(),
    db.collection('products').find({ status: 'approved' }).toArray(),
    db.collection('seller_applications').find({ status: 'approved' }).toArray(),
  ]);

  const productsBySeller = new Map();
  for (const product of approvedProducts) {
    const key = String(product.sellerId);
    if (!productsBySeller.has(key)) {
      productsBySeller.set(key, []);
    }
    productsBySeller.get(key).push(product);
  }

  const appBySeller = new Map();
  for (const app of approvedApps) {
    const key = String(app.userId);
    if (!appBySeller.has(key)) {
      appBySeller.set(key, app);
    }
  }

  const ranked = sellers
    .map((user) => {
      const sellerKey = String(user._id);
      const sellerProducts = productsBySeller.get(sellerKey) || [];
      const stats = computeSellerStats(sellerProducts);
      return formatPublicSeller(user, appBySeller.get(sellerKey), stats);
    })
    .filter((seller) => seller.approvedProductsCount > 0)
    .sort(
      (a, b) =>
        b.totalSales - a.totalSales ||
        b.averageRating - a.averageRating ||
        b.approvedProductsCount - a.approvedProductsCount
    );

  return ranked.slice(0, limit);
}

/**
 * Fetch a public active seller profile along with their approved products only.
 * @param {import('mongodb').ObjectId} sellerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getPublicSellerProfile(sellerId, database = null) {
  const db = database || (await connectDB());

  const user = await db
    .collection('user')
    .findOne({ _id: sellerId, role: 'seller', status: 'active' });

  if (!user) {
    throw new AppError(404, 'Seller not found');
  }

  const [applications, approvedProducts] = await Promise.all([
    db
      .collection('seller_applications')
      .find({ userId: sellerId, status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray(),
    db
      .collection('products')
      .find({ sellerId, status: 'approved' })
      .sort({ createdAt: -1 })
      .toArray(),
  ]);

  const application = applications[0] ?? null;
  const stats = computeSellerStats(approvedProducts);
  const seller = formatPublicSeller(user, application, stats);

  const creatorSummary = {
    id: seller.id,
    name: seller.name,
    image: seller.image,
    storeName: seller.storeName,
  };

  return {
    seller,
    products: approvedProducts.map((product) =>
      formatPublicProduct({ ...product, creator: creatorSummary })
    ),
  };
}
