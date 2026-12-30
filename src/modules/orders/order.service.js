import crypto from 'node:crypto';
import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { generatePrivateDownloadUrl } from '../../config/cloudinary.js';
import { env } from '../../config/env.js';
import { initSslcPayment, validateSslcTransaction } from '../../config/sslcommerz.js';
import { AppError } from '../../utils/AppError.js';
import { getCart } from '../cart/cart.service.js';

const ORDERS_COLLECTION = 'orders';
const PRODUCTS_COLLECTION = 'products';
const USERS_COLLECTION = 'user';
const COMMISSION_RATE = 0.1;

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);
const roundCurrency = (amount) => Math.round((Number(amount) || 0) * 100) / 100;

const SEEDED_FILE_KEY_PATTERN = /^pixel-mart\/products\/files\/(seed|demo)-/i;

function isSeededOrDemoProduct(product) {
  return (
    product?.isDemo === true ||
    SEEDED_FILE_KEY_PATTERN.test(String(product?.productFileKey || '').trim())
  );
}

/**
 * Build a URL/filesystem-safe "<product-slug>.<ext>" download filename
 * from the product slug (or name fallback) and fileType extension.
 * Seeded and demo placeholder archives are always .zip; seller uploads keep fileType.
 * @param {{ slug?: string, name?: string, fileType?: string, productFileKey?: string, isDemo?: boolean }} product
 */
export function buildProductDownloadFilename(product) {
  const slug =
    String(product?.slug || product?.name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pixelmart-product';

  const ext = isSeededOrDemoProduct(product)
    ? 'zip'
    : String(product?.fileType || '')
        .trim()
        .toLowerCase()
        .replace(/^\.+/, '')
        .replace(/[^a-z0-9]+/g, '');

  return ext ? `${slug}.${ext}` : slug;
}

/**
 * Format an order document safely for API responses.
 * @param {Record<string, any>} doc
 */
export function formatOrder(doc) {
  return {
    id: String(doc._id),
    buyerId: String(doc.buyerId),
    transactionId: doc.transactionId,
    status: doc.status,
    currency: doc.currency,
    subtotal: doc.subtotal,
    discount: doc.discount,
    finalAmount: doc.finalAmount,
    usdAmount: doc.usdAmount ?? doc.finalAmount,
    exchangeRate: doc.exchangeRate ?? null,
    bdtAmount: doc.bdtAmount ?? null,
    totalCommission: doc.totalCommission,
    totalSellerEarning: doc.totalSellerEarning,
    paymentMethod: doc.paymentMethod,
    paymentDetails: doc.paymentDetails ?? null,
    items: (doc.items || []).map((item) => ({
      productId: String(item.productId),
      sellerId: String(item.sellerId),
      name: item.name,
      thumbnail: item.thumbnail ?? null,
      fileType: item.fileType,
      fileSize: item.fileSize,
      price: item.price,
      discountPrice: item.discountPrice ?? null,
      unitAmount: item.unitAmount,
      commissionRate: item.commissionRate,
      platformCommission: item.platformCommission,
      sellerEarning: item.sellerEarning,
      lastDownloadedAt: item.lastDownloadedAt ?? null,
      downloadCount: item.downloadCount ?? 0,
    })),
    paidAt: doc.paidAt ?? null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * Create a pending order from the buyer's cart using server prices and initiate SSLCommerz payment.
 * @param {{ id: string, name?: string, email: string, phone?: string | null }} user
 * @param {{ callbackBaseUrl: string, phone?: string }} options
 * @param {{ database?: import('mongodb').Db | null, initPayment?: typeof initSslcPayment }} [deps]
 */
export async function initiateCheckout(
  user,
  { callbackBaseUrl, phone },
  {
    database = null,
    initPayment = initSslcPayment,
    exchangeRate = env.usdToBdtRate,
  } = {}
) {
  const db = database || (await connectDB());
  const cart = await getCart(user.id, db);

  if (!cart.items.length) {
    throw new AppError(400, 'Your cart is empty');
  }

  const productIds = cart.items.map((item) => new ObjectId(item.productId));
  const productDocs = await db
    .collection(PRODUCTS_COLLECTION)
    .find({ _id: { $in: productIds }, status: 'approved' })
    .toArray();

  const productMap = new Map(productDocs.map((doc) => [String(doc._id), doc]));
  if (productMap.size !== cart.items.length) {
    throw new AppError(400, 'One or more products in your cart are unavailable');
  }

  let subtotal = 0;
  let discount = 0;
  let finalAmount = 0;
  let totalCommission = 0;
  let totalSellerEarning = 0;

  const orderItems = cart.items.map((cartItem) => {
    const product = productMap.get(cartItem.productId);
    const price = roundCurrency(product.price);
    const hasDiscount =
      product.discountPrice !== null &&
      product.discountPrice !== undefined &&
      Number(product.discountPrice) < price;
    const discountPrice = hasDiscount ? roundCurrency(product.discountPrice) : null;
    const unitAmount = hasDiscount ? discountPrice : price;
    const platformCommission = roundCurrency(unitAmount * COMMISSION_RATE);
    const sellerEarning = roundCurrency(unitAmount - platformCommission);

    subtotal += price;
    discount += price - unitAmount;
    finalAmount += unitAmount;
    totalCommission += platformCommission;
    totalSellerEarning += sellerEarning;

    return {
      productId: product._id,
      sellerId: toObjectIdOrValue(product.sellerId),
      name: product.name,
      thumbnail: product.thumbnail ?? null,
      fileType: product.fileType,
      fileSize: product.fileSize,
      price,
      discountPrice,
      unitAmount,
      commissionRate: COMMISSION_RATE,
      platformCommission,
      sellerEarning,
    };
  });

  finalAmount = roundCurrency(finalAmount);
  if (finalAmount <= 0) {
    throw new AppError(400, 'Order total must be greater than zero for payment');
  }

  const usdAmount = finalAmount;
  const activeRate = Number(exchangeRate) > 0 ? Number(exchangeRate) : 125;
  const bdtAmount = roundCurrency(usdAmount * activeRate);
  if (bdtAmount <= 0) {
    throw new AppError(400, 'Converted BDT total must be greater than zero for payment');
  }

  const transactionId = `PM-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date();
  const baseCallback = callbackBaseUrl.replace(/\/+$/, '');

  const orderDoc = {
    _id: new ObjectId(),
    buyerId: toObjectIdOrValue(user.id),
    transactionId,
    status: 'pending',
    currency: 'BDT',
    subtotal: roundCurrency(subtotal),
    discount: roundCurrency(discount),
    finalAmount: usdAmount,
    usdAmount,
    exchangeRate: activeRate,
    bdtAmount,
    totalCommission: roundCurrency(totalCommission),
    totalSellerEarning: roundCurrency(totalSellerEarning),
    paymentMethod: 'sslcommerz',
    paymentDetails: null,
    items: orderItems,
    paidAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection(ORDERS_COLLECTION).insertOne(orderDoc);

  try {
    const productNames = orderItems
      .map((item) => item.name)
      .join(', ')
      .slice(0, 250);

    const payment = await initPayment({
      total_amount: bdtAmount.toFixed(2),
      currency: 'BDT',
      tran_id: transactionId,
      success_url: `${baseCallback}/api/orders/payment/success/${transactionId}`,
      fail_url: `${baseCallback}/api/orders/payment/fail/${transactionId}`,
      cancel_url: `${baseCallback}/api/orders/payment/cancel/${transactionId}`,
      ipn_url: `${baseCallback}/api/orders/payment/ipn`,
      shipping_method: 'NO',
      product_name: productNames,
      product_category: 'Digital Products',
      product_profile: 'non-physical-goods',
      cus_name: user.name || 'PixelMart Buyer',
      cus_email: user.email,
      cus_add1: 'Digital Delivery',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      cus_phone: phone || user.phone || '01700000000',
    });

    return {
      order: formatOrder(orderDoc),
      gatewayUrl: payment.gatewayUrl,
      sessionKey: payment.sessionKey,
    };
  } catch (error) {
    await db.collection(ORDERS_COLLECTION).updateOne(
      { _id: orderDoc._id, status: 'pending' },
      {
        $set: {
          status: 'failed',
          failureReason: error.message || 'Payment initiation failed',
          updatedAt: new Date(),
        },
      }
    );
    throw error;
  }
}

function buildSanitizedPaymentDetails(validation, valId, fallbackCurrency, validatedAt) {
  return {
    gateway: 'sslcommerz',
    transactionId: validation.tran_id,
    validationId: valId,
    bankTranId: validation.bank_tran_id ?? null,
    cardType: validation.card_type ?? null,
    cardBrand: validation.card_brand ?? null,
    cardIssuer: validation.card_issuer ?? null,
    cardIssuerCountry: validation.card_issuer_country ?? null,
    currency: validation.currency ?? fallbackCurrency,
    paidAmount: roundCurrency(Number(validation.amount)),
    validatedAt,
  };
}

/**
 * Validate an SSLCommerz transaction and atomically mark the pending order paid (idempotent).
 * Updates product & seller totalSales and clears the buyer's cart only on the winning transition.
 * @param {{ tranId: string, valId: string }} params
 * @param {{ database?: import('mongodb').Db | null, validatePayment?: typeof validateSslcTransaction }} [deps]
 */
export async function confirmOrderPayment(
  { tranId, valId },
  { database = null, validatePayment = validateSslcTransaction } = {}
) {
  if (!tranId) {
    throw new AppError(400, 'Transaction ID is required');
  }

  const db = database || (await connectDB());
  const orders = db.collection(ORDERS_COLLECTION);
  const existing = await orders.findOne({ transactionId: tranId });

  if (!existing) {
    throw new AppError(404, 'Order not found');
  }

  if (existing.status === 'paid') {
    return {
      order: formatOrder(existing),
      alreadyProcessed: true,
    };
  }

  if (existing.status !== 'pending') {
    throw new AppError(409, `Order is already ${existing.status}`);
  }

  if (!valId) {
    throw new AppError(400, 'Validation ID (val_id) is required');
  }

  const validation = await validatePayment(valId);
  const validationStatus = String(validation?.status || '').toUpperCase();

  if (validationStatus !== 'VALID' && validationStatus !== 'VALIDATED') {
    throw new AppError(400, 'Payment validation status is not valid');
  }

  if (validation?.tran_id !== existing.transactionId) {
    throw new AppError(400, 'Validated transaction ID mismatch');
  }

  const expectedAmount = Number(existing.bdtAmount ?? existing.finalAmount);
  const validatedAmount = Number(validation?.amount);
  if (
    !Number.isFinite(validatedAmount) ||
    Math.abs(validatedAmount - expectedAmount) >= 0.01
  ) {
    throw new AppError(400, 'Validated payment amount does not match order BDT total');
  }

  const expectedCurrency = String(existing.currency || 'BDT').toUpperCase();
  if (
    validation?.currency &&
    String(validation.currency).toUpperCase() !== expectedCurrency
  ) {
    throw new AppError(400, 'Validated payment currency mismatch');
  }

  const now = new Date();
  const paymentDetails = buildSanitizedPaymentDetails(
    validation,
    valId,
    existing.currency,
    now
  );

  // Atomic pending -> paid guard prevents duplicate side effects under concurrent callbacks/IPN.
  const updatedOrder = await orders.findOneAndUpdate(
    { _id: existing._id, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paymentDetails,
        paidAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedOrder) {
    const latest = await orders.findOne({ _id: existing._id });
    if (latest?.status === 'paid') {
      return {
        order: formatOrder(latest),
        alreadyProcessed: true,
      };
    }
    throw new AppError(409, 'Order state changed before payment confirmation');
  }

  const products = db.collection(PRODUCTS_COLLECTION);
  const users = db.collection(USERS_COLLECTION);

  const sellerAgg = new Map();
  for (const item of existing.items || []) {
    await products.updateOne(
      { _id: toObjectIdOrValue(item.productId) },
      {
        $inc: { salesCount: 1, totalSales: 1 },
        $set: { updatedAt: now },
      }
    );

    const sellerKey = String(item.sellerId);
    const prev = sellerAgg.get(sellerKey) || {
      sellerId: toObjectIdOrValue(item.sellerId),
      salesCount: 0,
      earnings: 0,
    };
    prev.salesCount += 1;
    prev.earnings = roundCurrency(prev.earnings + Number(item.sellerEarning || 0));
    sellerAgg.set(sellerKey, prev);
  }

  for (const sellerUpdate of sellerAgg.values()) {
    await users.updateOne(
      { _id: sellerUpdate.sellerId },
      {
        $inc: {
          totalSales: sellerUpdate.salesCount,
          totalEarnings: sellerUpdate.earnings,
        },
        $set: { updatedAt: now },
      }
    );
  }

  await users.updateOne(
    { _id: toObjectIdOrValue(existing.buyerId) },
    {
      $set: {
        cart: [],
        updatedAt: now,
      },
    }
  );

  return {
    order: formatOrder(updatedOrder),
    alreadyProcessed: false,
  };
}

/**
 * Mark a still-pending order as failed or cancelled without overwriting paid orders.
 * @param {{ tranId: string, status: 'failed' | 'cancelled', reason?: string }} params
 * @param {import('mongodb').Db | null} [database]
 */
export async function markPendingOrderStatus(
  { tranId, status, reason = '' },
  database = null
) {
  if (!tranId) {
    return null;
  }

  const db = database || (await connectDB());
  const now = new Date();
  const updated = await db.collection(ORDERS_COLLECTION).findOneAndUpdate(
    { transactionId: tranId, status: 'pending' },
    {
      $set: {
        status,
        ...(reason ? { failureReason: reason } : {}),
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  return updated ? formatOrder(updated) : null;
}

const PAID_ORDER_STATUSES = ['paid', 'completed'];

/**
 * List orders belonging to the authenticated buyer with pagination.
 * @param {string} buyerId
 * @param {{ status?: string, page: number, limit: number }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listBuyerOrders(buyerId, query, database = null) {
  const db = database || (await connectDB());
  const orders = db.collection(ORDERS_COLLECTION);

  const filter = { buyerId: toObjectIdOrValue(buyerId) };
  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    orders
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    orders.countDocuments(filter),
  ]);

  return {
    items: docs.map(formatOrder),
    meta: {
      total,
      page: query.page,
      totalPages: Math.ceil(total / query.limit),
      limit: query.limit,
    },
  };
}

/**
 * Fetch a single order owned by the authenticated buyer.
 * @param {ObjectId} orderId
 * @param {string} buyerId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getBuyerOrderById(orderId, buyerId, database = null) {
  const db = database || (await connectDB());
  const order = await db.collection(ORDERS_COLLECTION).findOne({ _id: orderId });

  if (!order) {
    throw new AppError(404, 'Order not found');
  }

  if (String(order.buyerId) !== String(toObjectIdOrValue(buyerId))) {
    throw new AppError(403, 'Forbidden: you do not own this order');
  }

  return formatOrder(order);
}

/**
 * Verify paid ownership of a purchased product, record download timestamp, and return a short-lived signed URL.
 * @param {string} buyerId
 * @param {{ productId: ObjectId, orderId?: ObjectId }} params
 * @param {{ database?: import('mongodb').Db | null, signDownloadUrl?: typeof generatePrivateDownloadUrl, expiresInSeconds?: number }} [deps]
 */
export async function generatePurchasedProductDownload(
  buyerId,
  { productId, orderId },
  {
    database = null,
    signDownloadUrl = generatePrivateDownloadUrl,
    expiresInSeconds = 300,
  } = {}
) {
  const db = database || (await connectDB());
  const orders = db.collection(ORDERS_COLLECTION);
  const buyerObjectId = toObjectIdOrValue(buyerId);

  let order;
  if (orderId) {
    order = await orders.findOne({ _id: orderId });
    if (!order) {
      throw new AppError(404, 'Order not found');
    }
    if (String(order.buyerId) !== String(buyerObjectId)) {
      throw new AppError(403, 'Forbidden: you do not own this order');
    }
    if (!PAID_ORDER_STATUSES.includes(order.status)) {
      throw new AppError(403, 'Forbidden: order payment is not completed');
    }
    const hasItem = (order.items || []).some(
      (item) => String(item.productId) === String(productId)
    );
    if (!hasItem) {
      throw new AppError(404, 'Product not found in this order');
    }
  } else {
    order = await orders.findOne({
      buyerId: buyerObjectId,
      status: { $in: PAID_ORDER_STATUSES },
      'items.productId': productId,
    });
    if (!order) {
      throw new AppError(403, 'Forbidden: you have not purchased this product');
    }
  }

  const product = await db
    .collection(PRODUCTS_COLLECTION)
    .findOne({ _id: productId });

  if (!product || !product.productFileKey) {
    throw new AppError(404, 'Product file not found');
  }

  const filename = buildProductDownloadFilename(product);
  const downloadUrl = signDownloadUrl(product.productFileKey, {
    expiresInSeconds,
    attachment: true,
    filename,
  });

  const now = new Date();
  await orders.updateOne(
    { _id: order._id, 'items.productId': productId },
    {
      $set: {
        'items.$.lastDownloadedAt': now,
        updatedAt: now,
      },
      $inc: {
        'items.$.downloadCount': 1,
      },
    }
  );

  return {
    orderId: String(order._id),
    productId: String(product._id),
    name: product.name,
    filename,
    fileType: product.fileType,
    fileSize: product.fileSize,
    downloadUrl,
    expiresInSeconds,
    lastDownloadedAt: now,
  };
}
