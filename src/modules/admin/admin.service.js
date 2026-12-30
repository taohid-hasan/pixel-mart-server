import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { formatOrder } from '../orders/order.service.js';
import { formatSellerProduct } from '../products/product.service.js';

const USERS_COLLECTION = 'user';
const SESSIONS_COLLECTION = 'session';
const PRODUCTS_COLLECTION = 'products';
const ORDERS_COLLECTION = 'orders';
const APPLICATIONS_COLLECTION = 'seller_applications';

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function formatAdminUser(doc) {
  return {
    id: String(doc._id),
    name: doc.name ?? '',
    email: doc.email ?? '',
    image: doc.image ?? null,
    role: doc.role ?? 'buyer',
    status: doc.status ?? 'active',
    phone: doc.phone ?? null,
    bio: doc.bio ?? null,
    emailVerified: Boolean(doc.emailVerified),
    totalSales: doc.totalSales ?? 0,
    totalEarnings: doc.totalEarnings ?? 0,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

async function assertNotLastActiveAdmin(user, db) {
  if (user.role !== 'admin' || user.status === 'blocked') {
    return;
  }

  const activeAdminCount = await db.collection(USERS_COLLECTION).countDocuments({
    role: 'admin',
    status: { $ne: 'blocked' },
  });

  if (activeAdminCount <= 1) {
    throw new AppError(409, 'Cannot remove or block the last active admin');
  }
}

/**
 * List users for admin management with optional role, status, search, and pagination.
 * @param {{ page: number, limit: number, search: string, role?: string, status?: string }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listAdminUsers(query, database = null) {
  const db = database || (await connectDB());
  const users = db.collection(USERS_COLLECTION);

  const filter = {};
  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    users.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).toArray(),
    users.countDocuments(filter),
  ]);

  return {
    items: docs.map(formatAdminUser),
    meta: {
      total,
      page: query.page,
      totalPages: Math.ceil(total / query.limit),
      limit: query.limit,
    },
  };
}

/**
 * Fetch a single user profile for admin inspection.
 * @param {ObjectId} userId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getAdminUserById(userId, database = null) {
  const db = database || (await connectDB());
  const user = await db.collection(USERS_COLLECTION).findOne({ _id: userId });

  if (!user) {
    throw new AppError(404, 'User not found');
  }

  return formatAdminUser(user);
}

/**
 * Change a user's role while ensuring the last active admin cannot be demoted.
 * @param {ObjectId} userId
 * @param {'admin' | 'seller' | 'buyer'} role
 * @param {import('mongodb').Db | null} [database]
 */
export async function changeAdminUserRole(userId, role, database = null) {
  const db = database || (await connectDB());
  const users = db.collection(USERS_COLLECTION);
  const existing = await users.findOne({ _id: userId });

  if (!existing) {
    throw new AppError(404, 'User not found');
  }

  if (role !== 'admin') {
    await assertNotLastActiveAdmin(existing, db);
  }

  const updated = await users.findOneAndUpdate(
    { _id: userId },
    { $set: { role, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  return formatAdminUser(updated);
}

/**
 * Block or unblock a user while protecting the last active admin; revokes sessions when blocked.
 * @param {ObjectId} userId
 * @param {'active' | 'blocked'} status
 * @param {import('mongodb').Db | null} [database]
 */
export async function setAdminUserStatus(userId, status, database = null) {
  const db = database || (await connectDB());
  const users = db.collection(USERS_COLLECTION);
  const existing = await users.findOne({ _id: userId });

  if (!existing) {
    throw new AppError(404, 'User not found');
  }

  if (status === 'blocked') {
    await assertNotLastActiveAdmin(existing, db);
  }

  const updated = await users.findOneAndUpdate(
    { _id: userId },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  if (status === 'blocked') {
    await db.collection(SESSIONS_COLLECTION).deleteMany({ userId });
  }

  return formatAdminUser(updated);
}

/**
 * List products across all statuses for admin moderation with search and pagination.
 * @param {{ page: number, limit: number, search: string, status?: string, category?: string, sellerId?: ObjectId }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listAdminProducts(query, database = null) {
  const db = database || (await connectDB());
  const products = db.collection(PRODUCTS_COLLECTION);

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.sellerId) filter.sellerId = query.sellerId;
  if (query.category) {
    if (ObjectId.isValid(query.category)) {
      filter.categoryId = new ObjectId(query.category);
    } else {
      filter['category.slug'] = query.category.toLowerCase();
    }
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [{ name: regex }, { shortDescription: regex }, { tags: regex }];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    products.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).toArray(),
    products.countDocuments(filter),
  ]);

  const sellerIds = [];
  const seen = new Set();
  for (const doc of docs) {
    const key = String(doc.sellerId);
    if (!seen.has(key)) {
      seen.add(key);
      sellerIds.push(toObjectIdOrValue(doc.sellerId));
    }
  }

  const [users, apps] = sellerIds.length
    ? await Promise.all([
        db.collection(USERS_COLLECTION).find({ _id: { $in: sellerIds } }).toArray(),
        db
          .collection(APPLICATIONS_COLLECTION)
          .find({ userId: { $in: sellerIds }, status: 'approved' })
          .toArray(),
      ])
    : [[], []];

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const storeMap = new Map(apps.map((a) => [String(a.userId), a.storeName]));

  const items = docs.map((doc) => {
    const sellerKey = String(doc.sellerId);
    const seller = userMap.get(sellerKey);
    return {
      ...formatSellerProduct(doc),
      reviewedBy: doc.reviewedBy ? String(doc.reviewedBy) : null,
      creator: seller
        ? {
            id: sellerKey,
            name: seller.name ?? '',
            email: seller.email ?? '',
            storeName: storeMap.get(sellerKey) ?? null,
          }
        : null,
    };
  });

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
 * Approve a product for public listing.
 */
export async function approveAdminProduct(
  productId,
  adminId,
  options = {},
  database = null
) {
  const db = database || (await connectDB());
  const now = new Date();

  const updateFields = {
    status: 'approved',
    rejectionReason: null,
    archivedAt: null,
    reviewedBy: toObjectIdOrValue(adminId),
    reviewedAt: now,
    updatedAt: now,
  };
  if (typeof options.isFeatured === 'boolean') {
    updateFields.isFeatured = options.isFeatured;
  }

  const updated = await db
    .collection(PRODUCTS_COLLECTION)
    .findOneAndUpdate({ _id: productId }, { $set: updateFields }, { returnDocument: 'after' });

  if (!updated) {
    throw new AppError(404, 'Product not found');
  }

  return formatSellerProduct(updated);
}

/**
 * Reject a product with a required moderation reason.
 */
export async function rejectAdminProduct(
  productId,
  adminId,
  reason,
  database = null
) {
  const db = database || (await connectDB());
  const now = new Date();

  const updated = await db.collection(PRODUCTS_COLLECTION).findOneAndUpdate(
    { _id: productId },
    {
      $set: {
        status: 'rejected',
        rejectionReason: reason,
        reviewedBy: toObjectIdOrValue(adminId),
        reviewedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError(404, 'Product not found');
  }

  return formatSellerProduct(updated);
}

/**
 * Archive a product via admin action.
 */
export async function archiveAdminProduct(productId, adminId, database = null) {
  const db = database || (await connectDB());
  const now = new Date();

  const updated = await db.collection(PRODUCTS_COLLECTION).findOneAndUpdate(
    { _id: productId },
    {
      $set: {
        status: 'archived',
        archivedAt: now,
        reviewedBy: toObjectIdOrValue(adminId),
        reviewedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError(404, 'Product not found');
  }

  return formatSellerProduct(updated);
}

/**
 * Permanently delete a product by ID.
 */
export async function deleteAdminProduct(productId, database = null) {
  const db = database || (await connectDB());
  const result = await db.collection(PRODUCTS_COLLECTION).deleteOne({ _id: productId });

  if (!result.deletedCount) {
    throw new AppError(404, 'Product not found');
  }

  return { deletedProductId: String(productId) };
}

/**
 * List orders for admin inspection (search by order ID or buyer email, status filter, no manual paid).
 */
export async function listAdminOrders(query, database = null) {
  const db = database || (await connectDB());
  const orders = db.collection(ORDERS_COLLECTION);

  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    const matchingUsers = await db
      .collection(USERS_COLLECTION)
      .find({ email: regex })
      .toArray();
    const buyerIds = matchingUsers.map((u) => u._id);

    const orClauses = [{ transactionId: regex }];
    if (ObjectId.isValid(query.search)) {
      orClauses.push({ _id: new ObjectId(query.search) });
    }
    if (buyerIds.length > 0) {
      orClauses.push({ buyerId: { $in: buyerIds } });
    }
    filter.$or = orClauses;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    orders.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).toArray(),
    orders.countDocuments(filter),
  ]);

  const buyerIds = [];
  const seen = new Set();
  for (const doc of docs) {
    const key = String(doc.buyerId);
    if (!seen.has(key)) {
      seen.add(key);
      buyerIds.push(toObjectIdOrValue(doc.buyerId));
    }
  }

  const buyers = buyerIds.length
    ? await db.collection(USERS_COLLECTION).find({ _id: { $in: buyerIds } }).toArray()
    : [];
  const buyerMap = new Map(buyers.map((b) => [String(b._id), b]));

  const items = docs.map((doc) => {
    const buyer = buyerMap.get(String(doc.buyerId));
    return {
      ...formatOrder(doc),
      buyer: buyer
        ? {
            id: String(buyer._id),
            name: buyer.name ?? '',
            email: buyer.email ?? '',
          }
        : null,
    };
  });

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
 * List payment transactions for admin inspection (search by transactionId, status filter, validation details).
 */
export async function listAdminPayments(query, database = null) {
  const db = database || (await connectDB());
  const orders = db.collection(ORDERS_COLLECTION);

  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [
      { transactionId: regex },
      { 'paymentDetails.validationId': regex },
      { 'paymentDetails.bankTranId': regex },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    orders.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).toArray(),
    orders.countDocuments(filter),
  ]);

  const buyerIds = [];
  const seen = new Set();
  for (const doc of docs) {
    const key = String(doc.buyerId);
    if (!seen.has(key)) {
      seen.add(key);
      buyerIds.push(toObjectIdOrValue(doc.buyerId));
    }
  }

  const buyers = buyerIds.length
    ? await db.collection(USERS_COLLECTION).find({ _id: { $in: buyerIds } }).toArray()
    : [];
  const buyerMap = new Map(buyers.map((b) => [String(b._id), b]));

  const items = docs.map((doc) => {
    const buyer = buyerMap.get(String(doc.buyerId));
    const details = doc.paymentDetails || null;
    return {
      orderId: String(doc._id),
      transactionId: doc.transactionId,
      status: doc.status,
      paymentMethod: doc.paymentMethod ?? 'sslcommerz',
      amount: doc.bdtAmount ?? doc.finalAmount,
      usdAmount: doc.usdAmount ?? doc.finalAmount,
      exchangeRate: doc.exchangeRate ?? null,
      bdtAmount: doc.bdtAmount ?? null,
      currency: doc.currency ?? 'BDT',
      buyer: buyer
        ? {
            id: String(buyer._id),
            name: buyer.name ?? '',
            email: buyer.email ?? '',
          }
        : null,
      validationDetails: details
        ? {
            gateway: details.gateway ?? 'sslcommerz',
            validationId: details.validationId ?? null,
            bankTranId: details.bankTranId ?? null,
            cardType: details.cardType ?? null,
            cardBrand: details.cardBrand ?? null,
            cardIssuer: details.cardIssuer ?? null,
            cardIssuerCountry: details.cardIssuerCountry ?? null,
            paidAmount: details.paidAmount ?? doc.bdtAmount ?? doc.finalAmount,
            currency: details.currency ?? doc.currency ?? 'BDT',
            validatedAt: details.validatedAt ?? null,
          }
        : null,
      failureReason: doc.failureReason ?? null,
      paidAt: doc.paidAt ?? null,
      createdAt: doc.createdAt ?? null,
    };
  });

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
