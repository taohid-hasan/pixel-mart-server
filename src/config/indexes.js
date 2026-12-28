import { connectDB } from './db.js';

async function ensureUniqueReviewIndex(reviews) {
  if (typeof reviews.indexes === 'function' && typeof reviews.dropIndex === 'function') {
    try {
      const existingIndexes = await reviews.indexes();
      const conflict = existingIndexes.find(
        (idx) => idx.name === 'productId_1_buyerId_1' && idx.unique !== true
      );
      if (conflict) {
        await reviews.dropIndex('productId_1_buyerId_1');
      }
    } catch (error) {
      // Ignore NamespaceNotFound (code 26) when the collection has not been created yet.
      if (error?.code !== 26 && error?.codeName !== 'NamespaceNotFound') {
        throw error;
      }
    }
  }

  await reviews.createIndex({ productId: 1, buyerId: 1 }, { unique: true });
}

/**
 * Create idempotent MongoDB indexes for products, categories, seller applications, reviews, and orders.
 * @param {import('mongodb').Db | null} [database]
 */
export async function ensureIndexes(database = null) {
  const db = database || (await connectDB());

  const products = db.collection('products');
  const categories = db.collection('categories');
  const applications = db.collection('seller_applications');
  const reviews = db.collection('reviews');
  const orders = db.collection('orders');

  await Promise.all([
    products.createIndex({ status: 1, createdAt: -1 }),
    products.createIndex({ status: 1, salesCount: -1, rating: -1 }),
    products.createIndex({ status: 1, price: 1 }),
    products.createIndex({ status: 1, categoryId: 1, createdAt: -1 }),
    products.createIndex({ status: 1, 'category.slug': 1, createdAt: -1 }),
    products.createIndex({ status: 1, fileType: 1 }),
    products.createIndex({ status: 1, rating: -1 }),
    products.createIndex({ status: 1, isFeatured: -1, rating: -1, salesCount: -1 }),
    products.createIndex({ sellerId: 1, status: 1, createdAt: -1 }),
    products.createIndex({ tags: 1 }),

    categories.createIndex({ slug: 1 }, { unique: true }),
    categories.createIndex({ active: 1, sortOrder: 1 }),

    applications.createIndex({ userId: 1, status: 1 }),
    applications.createIndex({ status: 1, createdAt: -1 }),

    reviews.createIndex({ productId: 1, createdAt: -1 }),
    reviews.createIndex({ createdAt: -1 }),
    ensureUniqueReviewIndex(reviews),
    reviews.createIndex({ sellerId: 1, rating: 1, createdAt: -1 }),

    orders.createIndex({ buyerId: 1, createdAt: -1 }),
    orders.createIndex({ buyerId: 1, status: 1, 'items.productId': 1 }),
    orders.createIndex({ transactionId: 1 }, { unique: true }),
    orders.createIndex({ 'items.sellerId': 1, status: 1 }),
  ]);
}
