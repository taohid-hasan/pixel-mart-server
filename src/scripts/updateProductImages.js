import { pathToFileURL } from 'node:url';
import { closeDB, connectDB } from '../config/db.js';
import { DEMO_PRODUCTS } from './seed.js';

/**
 * Update thumbnail and previewImages on existing demo products in MongoDB ($set only, no inserts).
 * @param {import('mongodb').Db | null} [database]
 */
export async function updateDemoProductImages(database = null) {
  const db = database || (await connectDB());
  const products = db.collection('products');
  const now = new Date();

  let matched = 0;
  let modified = 0;

  for (const item of DEMO_PRODUCTS) {
    const filter = item.slug
      ? { $or: [{ name: item.name }, { slug: item.slug }] }
      : { name: item.name };

    const result = await products.updateMany(filter, {
      $set: {
        thumbnail: item.thumbnail,
        previewImages: item.previewImages,
        updatedAt: now,
      },
    });

    matched += result.matchedCount ?? 0;
    modified += result.modifiedCount ?? 0;
  }

  return {
    totalTemplates: DEMO_PRODUCTS.length,
    matched,
    modified,
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await updateDemoProductImages();
    console.log(
      `Updated demo product images: ${result.matched} matched, ${result.modified} modified (templates: ${result.totalTemplates})`
    );
  } catch (error) {
    console.error('Failed to update demo product images:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
