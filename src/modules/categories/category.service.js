import { connectDB } from '../../config/db.js';

const COLLECTION = 'categories';

/**
 * Format a category document for API responses.
 * @param {Record<string, any>} doc
 */
export function formatCategory(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? '',
    active: Boolean(doc.active),
    sortOrder: doc.sortOrder ?? 0,
    createdAt: doc.createdAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

/**
 * Return all active categories sorted by display order and name.
 * @param {import('mongodb').Db | null} [database]
 */
export async function getActiveCategories(database = null) {
  const db = database || (await connectDB());
  const docs = await db
    .collection(COLLECTION)
    .find({ active: true })
    .sort({ sortOrder: 1, name: 1 })
    .toArray();

  return docs.map(formatCategory);
}
