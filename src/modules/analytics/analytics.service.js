import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';

const ORDERS_COLLECTION = 'orders';
const PRODUCTS_COLLECTION = 'products';
const REVIEWS_COLLECTION = 'reviews';
const USERS_COLLECTION = 'user';
const PAID_ORDER_STATUSES = ['paid', 'completed'];

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);

function getMonthsStartDate(months) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
}

/**
 * Aggregate buyer dashboard metrics using MongoDB aggregation pipelines only (paid orders only).
 * @param {string} buyerId
 * @param {{ limit?: number }} [options]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getBuyerAnalytics(
  buyerId,
  { limit = 10 } = {},
  database = null
) {
  const db = database || (await connectDB());
  const buyerObjectId = toObjectIdOrValue(buyerId);

  const [orderAggResult, reviewCountResult] = await Promise.all([
    db
      .collection(ORDERS_COLLECTION)
      .aggregate([
        {
          $match: {
            buyerId: buyerObjectId,
            status: { $in: PAID_ORDER_STATUSES },
          },
        },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  purchases: { $sum: 1 },
                  spent: { $sum: '$finalAmount' },
                  purchasedItemsCount: {
                    $sum: { $size: { $ifNull: ['$items', []] } },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  purchases: 1,
                  spent: { $round: ['$spent', 2] },
                  purchasedItemsCount: 1,
                },
              },
            ],
            downloadableProducts: [
              { $unwind: '$items' },
              { $group: { _id: '$items.productId' } },
              { $count: 'count' },
            ],
            recentPurchases: [
              { $sort: { paidAt: -1, createdAt: -1 } },
              { $unwind: '$items' },
              { $limit: limit },
              {
                $project: {
                  _id: 0,
                  orderId: { $toString: '$_id' },
                  transactionId: '$transactionId',
                  productId: { $toString: '$items.productId' },
                  name: '$items.name',
                  thumbnail: '$items.thumbnail',
                  fileType: '$items.fileType',
                  fileSize: '$items.fileSize',
                  amount: '$items.unitAmount',
                  paidAt: { $ifNull: ['$paidAt', '$createdAt'] },
                  lastDownloadedAt: { $ifNull: ['$items.lastDownloadedAt', null] },
                  downloadCount: { $ifNull: ['$items.downloadCount', 0] },
                },
              },
            ],
            recentDownloads: [
              { $unwind: '$items' },
              { $match: { 'items.lastDownloadedAt': { $ne: null } } },
              { $sort: { 'items.lastDownloadedAt': -1 } },
              { $limit: limit },
              {
                $project: {
                  _id: 0,
                  orderId: { $toString: '$_id' },
                  productId: { $toString: '$items.productId' },
                  name: '$items.name',
                  thumbnail: '$items.thumbnail',
                  fileType: '$items.fileType',
                  fileSize: '$items.fileSize',
                  lastDownloadedAt: '$items.lastDownloadedAt',
                  downloadCount: { $ifNull: ['$items.downloadCount', 1] },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection(REVIEWS_COLLECTION)
      .aggregate([
        { $match: { buyerId: buyerObjectId } },
        { $count: 'count' },
      ])
      .toArray(),
  ]);

  const orderFacet = orderAggResult[0] || {};
  const summary = orderFacet.summary?.[0] || {
    purchases: 0,
    spent: 0,
    purchasedItemsCount: 0,
  };

  return {
    purchases: summary.purchases,
    purchasedItemsCount: summary.purchasedItemsCount,
    spent: summary.spent,
    downloadableProducts: orderFacet.downloadableProducts?.[0]?.count ?? 0,
    reviews: reviewCountResult[0]?.count ?? 0,
    recentPurchases: orderFacet.recentPurchases || [],
    recentDownloads: orderFacet.recentDownloads || [],
  };
}

/**
 * Aggregate seller dashboard metrics using MongoDB aggregation pipelines only (paid orders only).
 * @param {string} sellerId
 * @param {{ limit?: number, months?: number }} [options]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getSellerAnalytics(
  sellerId,
  { limit = 10, months = 12 } = {},
  database = null
) {
  const db = database || (await connectDB());
  const sellerObjectId = toObjectIdOrValue(sellerId);
  const chartStartDate = getMonthsStartDate(months);

  const [productStatusRows, ratingRows, orderFacetRows] = await Promise.all([
    db
      .collection(PRODUCTS_COLLECTION)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db
      .collection(REVIEWS_COLLECTION)
      .aggregate([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            averageRating: { $round: ['$averageRating', 1] },
            reviewCount: 1,
          },
        },
      ])
      .toArray(),
    db
      .collection(ORDERS_COLLECTION)
      .aggregate([
        {
          $match: {
            status: { $in: PAID_ORDER_STATUSES },
            'items.sellerId': sellerObjectId,
          },
        },
        { $unwind: '$items' },
        { $match: { 'items.sellerId': sellerObjectId } },
        {
          $addFields: {
            effectiveDate: { $ifNull: ['$paidAt', '$createdAt'] },
          },
        },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  sales: { $sum: 1 },
                  grossRevenue: { $sum: '$items.unitAmount' },
                  commission: { $sum: '$items.platformCommission' },
                  earnings: { $sum: '$items.sellerEarning' },
                },
              },
              {
                $project: {
                  _id: 0,
                  sales: 1,
                  grossRevenue: { $round: ['$grossRevenue', 2] },
                  commission: { $round: ['$commission', 2] },
                  earnings: { $round: ['$earnings', 2] },
                },
              },
            ],
            monthlyChart: [
              { $match: { effectiveDate: { $gte: chartStartDate } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: '%Y-%m', date: '$effectiveDate' },
                  },
                  sales: { $sum: 1 },
                  revenue: { $sum: '$items.unitAmount' },
                  earnings: { $sum: '$items.sellerEarning' },
                },
              },
              { $sort: { _id: 1 } },
              {
                $project: {
                  _id: 0,
                  month: '$_id',
                  sales: 1,
                  revenue: { $round: ['$revenue', 2] },
                  earnings: { $round: ['$earnings', 2] },
                },
              },
            ],
            bestSellers: [
              {
                $group: {
                  _id: '$items.productId',
                  name: { $first: '$items.name' },
                  thumbnail: { $first: '$items.thumbnail' },
                  sales: { $sum: 1 },
                  revenue: { $sum: '$items.unitAmount' },
                  earnings: { $sum: '$items.sellerEarning' },
                },
              },
              { $sort: { sales: -1, earnings: -1 } },
              { $limit: limit },
              {
                $project: {
                  _id: 0,
                  productId: { $toString: '$_id' },
                  name: 1,
                  thumbnail: 1,
                  sales: 1,
                  revenue: { $round: ['$revenue', 2] },
                  earnings: { $round: ['$earnings', 2] },
                },
              },
            ],
            salesTable: [
              { $sort: { effectiveDate: -1 } },
              { $limit: limit },
              {
                $lookup: {
                  from: USERS_COLLECTION,
                  localField: 'buyerId',
                  foreignField: '_id',
                  as: 'buyer',
                },
              },
              { $unwind: { path: '$buyer', preserveNullAndEmptyArrays: true } },
              {
                $project: {
                  _id: 0,
                  orderId: { $toString: '$_id' },
                  transactionId: '$transactionId',
                  productId: { $toString: '$items.productId' },
                  productName: '$items.name',
                  buyerId: { $toString: '$buyerId' },
                  buyerName: { $ifNull: ['$buyer.name', 'Customer'] },
                  buyerEmail: { $ifNull: ['$buyer.email', null] },
                  unitAmount: '$items.unitAmount',
                  platformCommission: '$items.platformCommission',
                  sellerEarning: '$items.sellerEarning',
                  soldAt: '$effectiveDate',
                },
              },
            ],
            earningsHistory: [
              { $sort: { effectiveDate: -1 } },
              { $limit: limit },
              {
                $project: {
                  _id: 0,
                  orderId: { $toString: '$_id' },
                  transactionId: '$transactionId',
                  productId: { $toString: '$items.productId' },
                  productName: '$items.name',
                  grossAmount: '$items.unitAmount',
                  platformCommission: '$items.platformCommission',
                  sellerEarning: '$items.sellerEarning',
                  commissionRate: '$items.commissionRate',
                  earnedAt: '$effectiveDate',
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const productCounts = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    archived: 0,
  };
  for (const row of productStatusRows) {
    if (row._id && row._id in productCounts) {
      productCounts[row._id] = row.count;
    }
    productCounts.total += row.count;
  }

  const orderFacet = orderFacetRows[0] || {};
  const totals = orderFacet.totals?.[0] || {
    sales: 0,
    grossRevenue: 0,
    commission: 0,
    earnings: 0,
  };
  const ratingStats = ratingRows[0] || { averageRating: 0, reviewCount: 0 };

  return {
    productCounts,
    sales: totals.sales,
    grossRevenue: totals.grossRevenue,
    commission: totals.commission,
    earnings: totals.earnings,
    averageRating: ratingStats.averageRating ?? 0,
    reviewCount: ratingStats.reviewCount ?? 0,
    monthlyChart: orderFacet.monthlyChart || [],
    bestSellers: orderFacet.bestSellers || [],
    salesTable: orderFacet.salesTable || [],
    earningsHistory: orderFacet.earningsHistory || [],
  };
}

/**
 * Aggregate platform-wide admin metrics using MongoDB aggregation pipelines only (paid orders only).
 * @param {{ months?: number }} [options]
 * @param {import('mongodb').Db | null} [database]
 */
export async function getAdminAnalytics(
  { months = 12 } = {},
  database = null
) {
  const db = database || (await connectDB());
  const chartStartDate = getMonthsStartDate(months);

  const [userFacetRows, productFacetRows, orderFacetRows] = await Promise.all([
    db
      .collection(USERS_COLLECTION)
      .aggregate([
        {
          $facet: {
            counts: [
              {
                $group: {
                  _id: null,
                  users: { $sum: 1 },
                  sellers: {
                    $sum: { $cond: [{ $eq: ['$role', 'seller'] }, 1, 0] },
                  },
                  buyers: {
                    $sum: { $cond: [{ $eq: ['$role', 'buyer'] }, 1, 0] },
                  },
                  admins: {
                    $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] },
                  },
                  blocked: {
                    $sum: { $cond: [{ $eq: ['$status', 'blocked'] }, 1, 0] },
                  },
                },
              },
              { $project: { _id: 0 } },
            ],
            registrations: [
              { $match: { createdAt: { $gte: chartStartDate } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: '%Y-%m', date: '$createdAt' },
                  },
                  count: { $sum: 1 },
                  buyers: {
                    $sum: { $cond: [{ $eq: ['$role', 'buyer'] }, 1, 0] },
                  },
                  sellers: {
                    $sum: { $cond: [{ $eq: ['$role', 'seller'] }, 1, 0] },
                  },
                },
              },
              { $sort: { _id: 1 } },
              {
                $project: {
                  _id: 0,
                  month: '$_id',
                  count: 1,
                  buyers: 1,
                  sellers: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection(PRODUCTS_COLLECTION)
      .aggregate([
        {
          $facet: {
            counts: [
              {
                $group: {
                  _id: null,
                  products: { $sum: 1 },
                  pending: {
                    $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
                  },
                  approved: {
                    $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
                  },
                  rejected: {
                    $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] },
                  },
                  archived: {
                    $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] },
                  },
                },
              },
              { $project: { _id: 0 } },
            ],
            categoryDistribution: [
              { $match: { status: { $ne: 'archived' } } },
              {
                $group: {
                  _id: '$category.slug',
                  name: { $first: '$category.name' },
                  count: { $sum: 1 },
                  approvedCount: {
                    $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
                  },
                },
              },
              { $sort: { count: -1, name: 1 } },
              {
                $project: {
                  _id: 0,
                  slug: { $ifNull: ['$_id', 'uncategorized'] },
                  name: { $ifNull: ['$name', 'Uncategorized'] },
                  count: 1,
                  approvedCount: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    db
      .collection(ORDERS_COLLECTION)
      .aggregate([
        { $match: { status: { $in: PAID_ORDER_STATUSES } } },
        {
          $addFields: {
            effectiveDate: { $ifNull: ['$paidAt', '$createdAt'] },
          },
        },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  orders: { $sum: 1 },
                  revenue: { $sum: '$finalAmount' },
                  platformCommission: { $sum: '$totalCommission' },
                  sellerEarnings: { $sum: '$totalSellerEarning' },
                },
              },
              {
                $project: {
                  _id: 0,
                  orders: 1,
                  revenue: { $round: ['$revenue', 2] },
                  platformCommission: { $round: ['$platformCommission', 2] },
                  sellerEarnings: { $round: ['$sellerEarnings', 2] },
                },
              },
            ],
            monthlyRevenue: [
              { $match: { effectiveDate: { $gte: chartStartDate } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: '%Y-%m', date: '$effectiveDate' },
                  },
                  orders: { $sum: 1 },
                  revenue: { $sum: '$finalAmount' },
                  platformCommission: { $sum: '$totalCommission' },
                  sellerEarnings: { $sum: '$totalSellerEarning' },
                },
              },
              { $sort: { _id: 1 } },
              {
                $project: {
                  _id: 0,
                  month: '$_id',
                  orders: 1,
                  revenue: { $round: ['$revenue', 2] },
                  platformCommission: { $round: ['$platformCommission', 2] },
                  sellerEarnings: { $round: ['$sellerEarnings', 2] },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const userFacet = userFacetRows[0] || {};
  const userCounts = userFacet.counts?.[0] || {
    users: 0,
    sellers: 0,
    buyers: 0,
    admins: 0,
    blocked: 0,
  };

  const productFacet = productFacetRows[0] || {};
  const productCounts = productFacet.counts?.[0] || {
    products: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    archived: 0,
  };

  const orderFacet = orderFacetRows[0] || {};
  const orderTotals = orderFacet.totals?.[0] || {
    orders: 0,
    revenue: 0,
    platformCommission: 0,
    sellerEarnings: 0,
  };

  return {
    users: userCounts.users,
    sellers: userCounts.sellers,
    buyers: userCounts.buyers,
    admins: userCounts.admins,
    blockedUsers: userCounts.blocked,
    products: productCounts.products,
    pending: productCounts.pending,
    productCounts,
    orders: orderTotals.orders,
    revenue: orderTotals.revenue,
    platformCommission: orderTotals.platformCommission,
    sellerEarnings: orderTotals.sellerEarnings,
    monthlyRevenue: orderFacet.monthlyRevenue || [],
    registrations: userFacet.registrations || [],
    categoryDistribution: productFacet.categoryDistribution || [],
  };
}
