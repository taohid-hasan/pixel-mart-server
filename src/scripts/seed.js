import { pathToFileURL } from 'node:url';
import { ObjectId } from 'mongodb';
import { createAuth, validatePasswordStrength } from '../config/auth.js';
import { closeDB, connectDB, getClient } from '../config/db.js';
import { env } from '../config/env.js';
import { DEFAULT_CATEGORIES } from './seedCategories.js';

export const DEMO_PRODUCTS = [
  {
    name: 'SaaS Pulse Admin Dashboard',
    slug: 'saas-pulse-admin-dashboard',
    categorySlug: 'website-templates',
    shortDescription: 'Responsive Next.js SaaS admin template with dark mode and analytics widgets.',
    fullDescription:
      'Production-ready SaaS admin dashboard template featuring modular sections, authentication screens, billing tables, and responsive layouts built for fast product launches.',
    thumbnail: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1686061594225-3e92c0cd51b0?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-saas-pulse-admin-dashboard',
    price: 49,
    discountPrice: 35,
    tags: ['nextjs', 'saas', 'dashboard', 'tailwind'],
    fileType: 'zip',
    fileSize: 18_450_000,
    isFeatured: true,
  },
  {
    name: 'Agency Launchpad Landing Kit',
    slug: 'agency-launchpad-landing-kit',
    categorySlug: 'website-templates',
    shortDescription: 'High-converting creative studio and digital agency landing page template.',
    fullDescription:
      'Modern agency landing page bundle including hero variations, case-study grids, pricing comparison cards, and clean semantic markup.',
    thumbnail: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-agency-launchpad-landing-kit',
    price: 34,
    discountPrice: null,
    tags: ['landing-page', 'agency', 'portfolio', 'html'],
    fileType: 'zip',
    fileSize: 9_800_000,
    isFeatured: false,
  },
  {
    name: 'Fintech Mobile & Web UI System',
    slug: 'fintech-mobile-web-ui-system',
    categorySlug: 'ui-kits',
    shortDescription: '140+ Figma components and auto-layout screens for banking and wallet apps.',
    fullDescription:
      'Comprehensive Figma design system with light and dark color tokens, wallet cards, transfer flows, KYC screens, and chart primitives.',
    thumbnail: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1556740714-a8395b3bf30f?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-fintech-mobile-web-ui-system',
    price: 59,
    discountPrice: 44,
    tags: ['figma', 'fintech', 'ui-kit', 'design-system'],
    fileType: 'fig',
    fileSize: 26_200_000,
    isFeatured: true,
  },
  {
    name: 'Commerce Flow Component Kit',
    slug: 'commerce-flow-component-kit',
    categorySlug: 'ui-kits',
    shortDescription: 'Clean e-commerce storefront, cart drawer, and checkout UI kit.',
    fullDescription:
      'Complete e-commerce UI kit containing product cards, filter sidebars, checkout steppers, and order confirmation flows ready for desktop and mobile.',
    thumbnail: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1449247666642-264389f5f5b1?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-commerce-flow-component-kit',
    price: 42,
    discountPrice: 29,
    tags: ['ecommerce', 'ui-kit', 'checkout', 'figma'],
    fileType: 'fig',
    fileSize: 15_600_000,
    isFeatured: false,
  },
  {
    name: 'Express MongoDB Marketplace API',
    slug: 'express-mongodb-marketplace-api',
    categorySlug: 'source-code',
    shortDescription: 'Modular Express 5 ESM REST API starter with auth, RBAC, and validation.',
    fullDescription:
      'Clean Node.js Express 5 ES Modules starter featuring modular controllers, MongoDB native driver helpers, central error handling, and role guards.',
    thumbnail: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-express-mongodb-marketplace-api',
    price: 65,
    discountPrice: 49,
    tags: ['nodejs', 'express', 'mongodb', 'api'],
    fileType: 'zip',
    fileSize: 4_350_000,
    isFeatured: true,
  },
  {
    name: 'CLI Task Automation Toolkit',
    slug: 'cli-task-automation-toolkit',
    categorySlug: 'source-code',
    shortDescription: 'Zero-dependency Node.js CLI scripts for builds, backups, and deployments.',
    fullDescription:
      'Collection of well-documented ESM automation utilities covering database seeding, environment checks, log parsing, and release checks.',
    thumbnail: 'https://images.unsplash.com/photo-1532522750741-628fde798c73?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1516031190212-da133013de50?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-cli-task-automation-toolkit',
    price: 25,
    discountPrice: null,
    tags: ['cli', 'nodejs', 'scripts', 'automation'],
    fileType: 'zip',
    fileSize: 2_100_000,
    isFeatured: false,
  },
  {
    name: 'Minimalist Vector Icon Pack 500+',
    slug: 'minimalist-vector-icon-pack-500',
    categorySlug: 'graphics',
    shortDescription: '500+ pixel-aligned 24px SVG outline and duotone interface icons.',
    fullDescription:
      'Consistent 24px grid SVG icon library organized by category including commerce, analytics, media, files, and security symbols.',
    thumbnail: 'https://images.unsplash.com/photo-1626544827763-d516dce335e2?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-minimalist-vector-icon-pack',
    price: 19,
    discountPrice: 14,
    tags: ['icons', 'svg', 'vector', 'ui-assets'],
    fileType: 'svg',
    fileSize: 3_750_000,
    isFeatured: true,
  },
  {
    name: 'Studio Device Mockup Bundle',
    slug: 'studio-device-mockup-bundle',
    categorySlug: 'graphics',
    shortDescription: 'Layered PSD laptop, tablet, and smartphone showcase mockups.',
    fullDescription:
      'High-resolution smart-object PSD mockups with customizable backgrounds, soft studio lighting, and clean shadows for product previews.',
    thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-studio-device-mockup-bundle',
    price: 28,
    discountPrice: null,
    tags: ['mockups', 'psd', 'showcase', 'devices'],
    fileType: 'psd',
    fileSize: 48_500_000,
    isFeatured: false,
  },
  {
    name: 'Isometric Tech Illustrations Set',
    slug: 'isometric-tech-illustrations-set',
    categorySlug: 'illustrations',
    shortDescription: '32 editable vector scenes for cloud, AI, payments, and onboarding.',
    fullDescription:
      'Crisp isometric vector illustrations provided as layered SVG and AI files tailored for landing pages, empty states, and feature callouts.',
    thumbnail: 'https://images.unsplash.com/photo-1632900112366-ce054a609422?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1634942537034-2531766767d1?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-isometric-tech-illustrations',
    price: 39,
    discountPrice: 27,
    tags: ['illustrations', 'isometric', 'vector', 'svg'],
    fileType: 'svg',
    fileSize: 12_400_000,
    isFeatured: true,
  },
  {
    name: 'Editorial Character Spot Scenes',
    slug: 'editorial-character-spot-scenes',
    categorySlug: 'illustrations',
    shortDescription: '24 warm editorial spot illustrations for blogs and product guides.',
    fullDescription:
      'Expressive character scenes crafted with clean shapes and easy-to-recolor swatches for SaaS empty states and newsletters.',
    thumbnail: 'https://images.unsplash.com/photo-1741184353734-8450783563d9?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1618005198919-d3d4b5a92ead?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-editorial-character-spot-scenes',
    price: 32,
    discountPrice: null,
    tags: ['illustrations', 'editorial', 'characters', 'ai'],
    fileType: 'ai',
    fileSize: 14_900_000,
    isFeatured: false,
  },
  {
    name: 'Practical System Design Handbook',
    slug: 'practical-system-design-handbook',
    categorySlug: 'e-books',
    shortDescription: '180-page illustrated PDF guide to caching, queues, indexing, and scaling.',
    fullDescription:
      'Deep dive into real-world backend architecture patterns, MongoDB indexing strategies, idempotent payments, and observability checklists.',
    thumbnail: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1495640388908-05fa85288e61?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-practical-system-design-handbook',
    price: 24,
    discountPrice: 18,
    tags: ['ebook', 'architecture', 'backend', 'pdf'],
    fileType: 'pdf',
    fileSize: 8_200_000,
    isFeatured: true,
  },
  {
    name: 'Series A Startup Pitch Deck',
    slug: 'series-a-startup-pitch-deck',
    categorySlug: 'presentations',
    shortDescription: '40+ investor-ready slide layouts with charts, metrics, and roadmap grids.',
    fullDescription:
      'Structured PowerPoint pitch deck template covering problem, solution, traction metrics, unit economics, market sizing, and team slides.',
    thumbnail: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&h=600&fit=crop',
      'https://images.unsplash.com/photo-1552664730-d307ca884978?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/seed-series-a-startup-pitch-deck',
    price: 29,
    discountPrice: null,
    tags: ['pitch-deck', 'presentation', 'startup', 'pptx'],
    fileType: 'pptx',
    fileSize: 16_700_000,
    isFeatured: false,
  },
];

async function upsertActiveCategories(db) {
  const categories = db.collection('categories');
  const now = new Date();
  const categoryMap = new Map();
  let upserted = 0;

  for (const item of DEFAULT_CATEGORIES) {
    const result = await categories.findOneAndUpdate(
      { slug: item.slug },
      {
        $set: {
          name: item.name,
          description: item.description,
          active: true,
          sortOrder: item.sortOrder,
          updatedAt: now,
        },
        $setOnInsert: {
          _id: new ObjectId(),
          slug: item.slug,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    if (result) {
      categoryMap.set(item.slug, {
        id: result._id,
        name: result.name,
        slug: result.slug,
      });
      upserted += 1;
    }
  }

  return { categoryMap, upserted };
}

export async function ensureDemoSeller(db, client, config = env) {
  const sellerEmail = config.seedSellerEmail?.trim().toLowerCase();
  const sellerPassword = config.seedSellerPassword;
  const sellerName = config.seedSellerName?.trim() || 'PixelMart Demo Seller';

  if (!sellerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sellerEmail)) {
    throw new Error('SEED_SELLER_EMAIL environment variable must be a valid email address');
  }

  validatePasswordStrength(sellerPassword);

  const users = db.collection('user');
  const existingUser = await users.findOne({ email: sellerEmail });

  if (existingUser) {
    if (existingUser.role !== 'seller' || existingUser.status !== 'active') {
      await users.updateOne(
        { _id: existingUser._id },
        {
          $set: {
            role: 'seller',
            status: 'active',
            emailVerified: true,
            updatedAt: new Date(),
          },
        }
      );
    }

    return {
      action: 'existing',
      id: existingUser._id,
      email: sellerEmail,
      name: existingUser.name || sellerName,
    };
  }

  const auth = createAuth(db, client);
  const signUpResult = await auth.api.signUpEmail({
    body: {
      name: sellerName,
      email: sellerEmail,
      password: sellerPassword,
      image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=256&h=256&fit=crop',
      bio: 'Curated digital templates, UI kits, and developer assets.',
    },
  });

  const createdUserId = signUpResult?.user?.id;
  if (!createdUserId) {
    throw new Error('Better Auth failed to create demo seller');
  }

  const sellerObjectId = ObjectId.isValid(createdUserId)
    ? new ObjectId(createdUserId)
    : createdUserId;

  await users.updateOne(
    { _id: sellerObjectId },
    {
      $set: {
        role: 'seller',
        status: 'active',
        emailVerified: true,
        updatedAt: new Date(),
      },
    }
  );

  return {
    action: 'created',
    id: sellerObjectId,
    email: sellerEmail,
    name: sellerName,
  };
}

export async function upsertApprovedProducts(db, sellerId, categoryMap) {
  const products = db.collection('products');
  const baseTime = Date.now();
  let created = 0;
  let updated = 0;

  for (let i = 0; i < DEMO_PRODUCTS.length; i += 1) {
    const item = DEMO_PRODUCTS[i];
    const category = categoryMap.get(item.categorySlug);
    if (!category) {
      throw new Error(`Missing category for slug: ${item.categorySlug}. Run "npm run seed:categories" first.`);
    }

    const timestamp = new Date(baseTime - (DEMO_PRODUCTS.length - i) * 60_000);
    const result = await products.updateOne(
      { sellerId, name: item.name },
      {
        $set: {
          categoryId: category.id,
          category,
          shortDescription: item.shortDescription,
          fullDescription: item.fullDescription,
          thumbnail: item.thumbnail,
          previewImages: item.previewImages,
          productFileKey: item.productFileKey,
          price: item.price,
          discountPrice: item.discountPrice,
          tags: item.tags,
          fileType: item.fileType,
          fileSize: item.fileSize,
          status: 'approved',
          isFeatured: item.isFeatured,
          rejectionReason: null,
          reviewedBy: null,
          reviewedAt: timestamp,
          archivedAt: null,
          updatedAt: timestamp,
        },
        $setOnInsert: {
          _id: new ObjectId(),
          sellerId,
          name: item.name,
          salesCount: 0,
          rating: 0,
          reviewCount: 0,
          createdAt: timestamp,
        },
      },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      created += 1;
    } else {
      updated += 1;
    }
  }

  return { total: DEMO_PRODUCTS.length, created, updated };
}

/**
 * Idempotently seed active categories, a demo seller via Better Auth, and 12 approved products.
 * @param {{ database?: import('mongodb').Db | null, client?: import('mongodb').MongoClient | null, config?: typeof env }} [deps]
 */
export async function seedAll({ database = null, client = null, config = env } = {}) {
  const db = database || (await connectDB());
  const activeClient = client ?? getClient();

  const { categoryMap, upserted } = await upsertActiveCategories(db);
  const seller = await ensureDemoSeller(db, activeClient, config);
  const products = await upsertApprovedProducts(db, seller.id, categoryMap);

  return {
    categoriesUpserted: upserted,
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
    const result = await seedAll();
    console.log(
      `Seed complete: ${result.categoriesUpserted} categories upserted, seller ${result.seller.action} (${result.seller.email}), products ${result.products.created} created / ${result.products.updated} upserted`
    );
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
