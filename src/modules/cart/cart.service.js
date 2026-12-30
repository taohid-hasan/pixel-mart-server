import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { enrichProductsWithCreator } from '../products/product.service.js';

const USERS_COLLECTION = 'user';
const PRODUCTS_COLLECTION = 'products';
const ORDERS_COLLECTION = 'orders';
const PAID_ORDER_STATUSES = ['paid', 'completed'];

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);
const roundCurrency = (amount) => Math.round((Number(amount) || 0) * 100) / 100;

async function findPurchasedProductIds(buyerId, productIds, db) {
  if (!productIds.length) {
    return new Set();
  }

  const buyerObjectId = toObjectIdOrValue(buyerId);
  const orders = await db
    .collection(ORDERS_COLLECTION)
    .find({
      buyerId: buyerObjectId,
      status: { $in: PAID_ORDER_STATUSES },
      'items.productId': { $in: productIds },
    })
    .toArray();

  const purchasedSet = new Set();
  for (const order of orders) {
    for (const item of order.items || []) {
      if (item?.productId) {
        purchasedSet.add(String(item.productId));
      }
    }
  }
  return purchasedSet;
}

function calculateCartSummary(items, exchangeRate = env.usdToBdtRate) {
  let subtotal = 0;
  let discount = 0;
  let finalAmount = 0;

  for (const item of items) {
    const price = Number(item.price) || 0;
    const hasDiscount =
      item.discountPrice !== null &&
      item.discountPrice !== undefined &&
      Number(item.discountPrice) < price;
    const effectivePrice = hasDiscount ? Number(item.discountPrice) : price;

    subtotal += price;
    discount += price - effectivePrice;
    finalAmount += effectivePrice;
  }

  const roundedFinal = roundCurrency(finalAmount);

  return {
    itemCount: items.length,
    subtotal: roundCurrency(subtotal),
    discount: roundCurrency(discount),
    finalAmount: roundedFinal,
    exchangeRate,
    bdtAmount: roundCurrency(roundedFinal * exchangeRate),
  };
}

async function buildCartState(buyerId, db) {
  const userFilter = { _id: toObjectIdOrValue(buyerId) };
  const user = await db.collection(USERS_COLLECTION).findOne(userFilter);

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  const rawCart = Array.isArray(user.cart) ? user.cart : [];
  if (!rawCart.length) {
    return {
      items: [],
      summary: calculateCartSummary([]),
      removedCount: 0,
    };
  }

  const cartEntries = [];
  const productIds = [];
  const seen = new Set();

  for (const entry of rawCart) {
    const pid = entry?.productId;
    if (!pid) continue;
    const key = String(pid);
    if (seen.has(key)) continue;
    seen.add(key);
    const objId = toObjectIdOrValue(pid);
    cartEntries.push({ productId: objId, addedAt: entry.addedAt ?? null });
    productIds.push(objId);
  }

  const [approvedProducts, purchasedIds] = await Promise.all([
    db
      .collection(PRODUCTS_COLLECTION)
      .find({ _id: { $in: productIds }, status: 'approved' })
      .toArray(),
    findPurchasedProductIds(buyerId, productIds, db),
  ]);

  const enrichedProducts = await enrichProductsWithCreator(approvedProducts, db);
  const productMap = new Map(enrichedProducts.map((p) => [p.id, p]));

  const validEntries = [];
  const items = [];

  for (const entry of cartEntries) {
    const key = String(entry.productId);
    const product = productMap.get(key);

    if (!product || purchasedIds.has(key)) {
      continue;
    }

    validEntries.push(entry);

    const hasDiscount =
      product.discountPrice !== null &&
      product.discountPrice !== undefined &&
      product.discountPrice < product.price;
    const effectivePrice = hasDiscount ? product.discountPrice : product.price;

    items.push({
      productId: product.id,
      name: product.name,
      thumbnail: product.thumbnail,
      category: product.category,
      creator: product.creator ?? null,
      fileType: product.fileType,
      fileSize: product.fileSize,
      price: roundCurrency(product.price),
      discountPrice: hasDiscount ? roundCurrency(product.discountPrice) : null,
      effectivePrice: roundCurrency(effectivePrice),
      addedAt: entry.addedAt,
    });
  }

  const removedCount = rawCart.length - validEntries.length;
  if (removedCount > 0) {
    await db.collection(USERS_COLLECTION).updateOne(userFilter, {
      $set: {
        cart: validEntries,
        updatedAt: new Date(),
      },
    });
  }

  return {
    items,
    summary: calculateCartSummary(items),
    removedCount,
  };
}

/**
 * Add an approved, unpurchased product to the buyer's embedded cart.
 * @param {string} buyerId
 * @param {ObjectId} productId
 * @param {import('mongodb').Db | null} [database]
 */
export async function addToCart(buyerId, productId, database = null) {
  const db = database || (await connectDB());
  const userFilter = { _id: toObjectIdOrValue(buyerId) };

  const [user, product, purchasedIds] = await Promise.all([
    db.collection(USERS_COLLECTION).findOne(userFilter),
    db.collection(PRODUCTS_COLLECTION).findOne({ _id: productId }),
    findPurchasedProductIds(buyerId, [productId], db),
  ]);

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  if (!product) {
    throw new AppError(404, 'Product not found');
  }

  if (product.status !== 'approved') {
    throw new AppError(400, 'Only approved products can be added to cart');
  }

  if (purchasedIds.has(String(productId))) {
    throw new AppError(409, 'You have already purchased this product');
  }

  const existingCart = Array.isArray(user.cart) ? user.cart : [];
  if (existingCart.some((item) => String(item?.productId) === String(productId))) {
    throw new AppError(409, 'Product is already in your cart');
  }

  const now = new Date();
  const updatedCart = [...existingCart, { productId, addedAt: now }];

  await db.collection(USERS_COLLECTION).updateOne(userFilter, {
    $set: {
      cart: updatedCart,
      updatedAt: now,
    },
  });

  return buildCartState(buyerId, db);
}

/**
 * Remove a product from the buyer's embedded cart.
 * @param {string} buyerId
 * @param {ObjectId} productId
 * @param {import('mongodb').Db | null} [database]
 */
export async function removeFromCart(buyerId, productId, database = null) {
  const db = database || (await connectDB());
  const userFilter = { _id: toObjectIdOrValue(buyerId) };
  const user = await db.collection(USERS_COLLECTION).findOne(userFilter);

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  const existingCart = Array.isArray(user.cart) ? user.cart : [];
  const filteredCart = existingCart.filter(
    (item) => String(item?.productId) !== String(productId)
  );

  if (filteredCart.length === existingCart.length) {
    throw new AppError(404, 'Product not found in cart');
  }

  await db.collection(USERS_COLLECTION).updateOne(userFilter, {
    $set: {
      cart: filteredCart,
      updatedAt: new Date(),
    },
  });

  return buildCartState(buyerId, db);
}

/**
 * Clear all items from the buyer's embedded cart.
 * @param {string} buyerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function clearCart(buyerId, database = null) {
  const db = database || (await connectDB());
  const userFilter = { _id: toObjectIdOrValue(buyerId) };

  await db.collection(USERS_COLLECTION).updateOne(userFilter, {
    $set: {
      cart: [],
      updatedAt: new Date(),
    },
  });

  return {
    items: [],
    summary: calculateCartSummary([]),
    removedCount: 0,
  };
}

/**
 * Get the buyer's cart items and server-calculated summary.
 * @param {string} buyerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getCart(buyerId, database = null) {
  const db = database || (await connectDB());
  return buildCartState(buyerId, db);
}
