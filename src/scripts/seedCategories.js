import { pathToFileURL } from 'node:url';
import { ObjectId } from 'mongodb';
import { closeDB, connectDB } from '../config/db.js';

export const DEFAULT_CATEGORIES = [
  {
    name: 'Website Templates',
    slug: 'website-templates',
    description: 'Responsive HTML, Next.js, and landing page templates.',
    sortOrder: 1,
  },
  {
    name: 'UI Kits',
    slug: 'ui-kits',
    description: 'Design systems, component libraries, and Figma UI kits.',
    sortOrder: 2,
  },
  {
    name: 'Source Code',
    slug: 'source-code',
    description: 'Production-ready scripts, starter kits, and full-stack modules.',
    sortOrder: 3,
  },
  {
    name: 'Graphics',
    slug: 'graphics',
    description: 'Icons, textures, mockups, and social media graphic packs.',
    sortOrder: 4,
  },
  {
    name: 'Illustrations',
    slug: 'illustrations',
    description: 'Vector, 3D, and hand-crafted digital illustration sets.',
    sortOrder: 5,
  },
  {
    name: 'E-Books',
    slug: 'e-books',
    description: 'Digital guides, handbooks, and technical e-books.',
    sortOrder: 6,
  },
  {
    name: 'Presentations',
    slug: 'presentations',
    description: 'Pitch decks, keynote slides, and presentation templates.',
    sortOrder: 7,
  },
];

/**
 * Seed default categories idempotently with `active: true`.
 * @param {import('mongodb').Db | null} [database]
 */
export async function seedCategories(database = null) {
  const db = database || (await connectDB());
  const collection = db.collection('categories');

  await collection.createIndex({ slug: 1 }, { unique: true });

  const now = new Date();
  let created = 0;
  let updated = 0;

  for (const item of DEFAULT_CATEGORIES) {
    const existing = await collection.findOne({ slug: item.slug });

    if (existing) {
      await collection.updateOne(
        { _id: existing._id },
        {
          $set: {
            name: item.name,
            description: item.description,
            sortOrder: item.sortOrder,
            updatedAt: now,
          },
        }
      );
      updated += 1;
    } else {
      await collection.insertOne({
        _id: new ObjectId(),
        name: item.name,
        slug: item.slug,
        description: item.description,
        active: true,
        sortOrder: item.sortOrder,
        createdAt: now,
        updatedAt: now,
      });
      created += 1;
    }
  }

  return {
    total: DEFAULT_CATEGORIES.length,
    created,
    updated,
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await seedCategories();
    console.log(
      `Seeded categories: ${result.created} created, ${result.updated} updated (total ${result.total})`
    );
  } catch (error) {
    console.error('Failed to seed categories:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
