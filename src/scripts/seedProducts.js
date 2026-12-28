import { pathToFileURL } from 'node:url';
import { closeDB, connectDB, getClient } from '../config/db.js';
import { env } from '../config/env.js';
import { ensureDemoSeller, upsertApprovedProducts } from './seed.js';

/**
 * Ensure the demo seller exists via Better Auth and upsert 12 approved products
 * using the existing categories in MongoDB.
 * @param {{ database?: import('mongodb').Db | null, client?: import('mongodb').MongoClient | null, config?: typeof env }} [deps]
 */
export async function seedProducts({ database = null, client = null, config = env } = {}) {
  const db = database || (await connectDB());
  const activeClient = client ?? getClient();

  const categoryDocs = await db
    .collection('categories')
    .find({ active: true })
    .toArray();

  if (!categoryDocs.length) {
    throw new Error('No active categories found. Run "npm run seed:categories" first.');
  }

  const categoryMap = new Map(
    categoryDocs.map((doc) => [
      doc.slug,
      { id: doc._id, name: doc.name, slug: doc.slug },
    ])
  );

  const seller = await ensureDemoSeller(db, activeClient, config);
  const products = await upsertApprovedProducts(db, seller.id, categoryMap);

  return {
    seller: {
      action: seller.action,
      id: String(seller.id),
      email: seller.email,
    },
    products,
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await seedProducts();
    console.log(
      `Seeded products: seller ${result.seller.action} (${result.seller.email}), ${result.products.created} created, ${result.products.updated} updated (total ${result.products.total})`
    );
  } catch (error) {
    console.error('Failed to seed products:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
