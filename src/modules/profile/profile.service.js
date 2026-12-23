import { ObjectId } from 'mongodb';
import { connectDB } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

const toUserFilter = (userId) =>
  ObjectId.isValid(userId) ? { _id: new ObjectId(userId) } : { _id: userId };

/**
 * Shape a MongoDB user document into a safe public profile object.
 * @param {Record<string, any>} user
 */
export function formatProfile(user) {
  return {
    id: user._id ? String(user._id) : String(user.id),
    name: user.name ?? '',
    email: user.email ?? '',
    image: user.image ?? null,
    role: user.role ?? 'buyer',
    status: user.status ?? 'active',
    phone: user.phone ?? null,
    bio: user.bio ?? null,
    emailVerified: Boolean(user.emailVerified),
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

/**
 * Fetch the authenticated user's profile by user ID.
 * @param {string} userId
 * @param {import('mongodb').Db | null} [database]
 */
export async function getProfile(userId, database = null) {
  const db = database || (await connectDB());
  const user = await db.collection('user').findOne(toUserFilter(userId));

  if (!user) {
    throw new AppError(404, 'User profile not found');
  }

  return formatProfile(user);
}

/**
 * Update allowed profile fields (name, image, phone, bio) for the authenticated user.
 * @param {string} userId
 * @param {{ name?: string, image?: string | null, phone?: string | null, bio?: string | null }} updates
 * @param {import('mongodb').Db | null} [database]
 */
export async function updateProfile(userId, updates, database = null) {
  const db = database || (await connectDB());
  const updatedUser = await db.collection('user').findOneAndUpdate(
    toUserFilter(userId),
    {
      $set: {
        ...updates,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedUser) {
    throw new AppError(404, 'User profile not found');
  }

  return formatProfile(updatedUser);
}
