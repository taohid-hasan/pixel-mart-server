import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const COLLECTION = 'seller_applications';

const toObjectIdOrValue = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : id);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Format a seller application document for API responses.
 * @param {Record<string, any>} doc
 */
export function formatApplication(doc) {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    applicantName: doc.applicantName ?? '',
    applicantEmail: doc.applicantEmail ?? '',
    storeName: doc.storeName,
    storeDescription: doc.storeDescription,
    contactInfo: doc.contactInfo,
    status: doc.status,
    reviewNote: doc.reviewNote ?? null,
    reviewedBy: doc.reviewedBy ? String(doc.reviewedBy) : null,
    reviewedAt: doc.reviewedAt ?? null,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * Submit a new seller application for a buyer; blocks duplicate pending applications.
 * @param {{ id: string, name?: string, email?: string }} user
 * @param {{ storeName: string, storeDescription: string, contactInfo: unknown }} input
 * @param {import('mongodb').Db | null} [database]
 */
export async function createSellerApplication(user, input, database = null) {
  const db = database || (await connectDB());
  const applications = db.collection(COLLECTION);
  const userId = toObjectIdOrValue(user.id);

  const existingPending = await applications.findOne({
    userId,
    status: 'pending',
  });

  if (existingPending) {
    throw new AppError(409, 'You already have a pending seller application');
  }

  const now = new Date();
  const doc = {
    _id: new ObjectId(),
    userId,
    applicantName: user.name ?? '',
    applicantEmail: user.email ?? '',
    storeName: input.storeName,
    storeDescription: input.storeDescription,
    contactInfo: input.contactInfo,
    status: 'pending',
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await applications.insertOne(doc);
  return formatApplication(doc);
}

/**
 * Get the authenticated user's latest seller application status and submission history.
 * @param {string} rawUserId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getUserApplications(rawUserId, database = null) {
  const db = database || (await connectDB());
  const userId = toObjectIdOrValue(rawUserId);

  const docs = await db
    .collection(COLLECTION)
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray();

  const applications = docs.map(formatApplication);
  return {
    latest: applications[0] ?? null,
    applications,
  };
}

/**
 * List seller applications for admin review with optional filtering and pagination.
 * @param {{ status?: string, page: number, limit: number, search: string }} query
 * @param {import('mongodb').Db | null} [database]
 */
export async function listSellerApplications(query, database = null) {
  const db = database || (await connectDB());
  const applications = db.collection(COLLECTION);

  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [
      { storeName: regex },
      { applicantName: regex },
      { applicantEmail: regex },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    applications
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    applications.countDocuments(filter),
  ]);

  return {
    items: docs.map(formatApplication),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Approve or reject a pending seller application; approval promotes the user to seller.
 * @param {ObjectId} applicationId
 * @param {{ status: 'approved' | 'rejected', reviewNote: string | null }} review
 * @param {string} adminUserId
 * @param {import('mongodb').Db | null} [database]
 */
export async function reviewSellerApplication(
  applicationId,
  review,
  adminUserId,
  database = null
) {
  const db = database || (await connectDB());
  const applications = db.collection(COLLECTION);
  const users = db.collection('user');

  const existing = await applications.findOne({ _id: applicationId });
  if (!existing) {
    throw new AppError(404, 'Seller application not found');
  }

  if (existing.status !== 'pending') {
    throw new AppError(409, `Application has already been ${existing.status}`);
  }

  const now = new Date();

  if (review.status === 'approved') {
    const applicant = await users.findOne({ _id: existing.userId });
    if (!applicant) {
      throw new AppError(404, 'Applicant user not found');
    }
    if (applicant.status === 'blocked') {
      throw new AppError(409, 'Cannot approve application for a blocked user');
    }
  }

  const updatedApp = await applications.findOneAndUpdate(
    { _id: applicationId, status: 'pending' },
    {
      $set: {
        status: review.status,
        reviewNote: review.reviewNote,
        reviewedBy: toObjectIdOrValue(adminUserId),
        reviewedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedApp) {
    throw new AppError(409, 'Application has already been reviewed');
  }

  if (review.status === 'approved') {
    await users.updateOne(
      { _id: existing.userId },
      { $set: { role: 'seller', updatedAt: now } }
    );
  }

  return formatApplication(updatedApp);
}
