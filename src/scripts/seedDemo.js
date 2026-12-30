import { pathToFileURL } from 'node:url';
import { ObjectId } from 'mongodb';
import { createAuth, validatePasswordStrength } from '../config/auth.js';
import { closeDB, connectDB, getClient } from '../config/db.js';
import { env } from '../config/env.js';
import { recalculateProductRating } from '../modules/reviews/review.service.js';

const DEMO_EMAIL_DOMAIN = '@demo.pixelmart.com';
const COMMISSION_RATE = 0.1;

const roundCurrency = (amount) => Math.round((Number(amount) || 0) * 100) / 100;

const DEMO_SELLERS = [
  {
    key: 'maya',
    name: 'Maya Lin',
    email: `studio-nova${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=256&h=256&fit=crop',
    phone: '+1-415-555-0141',
    bio: 'Product designer crafting clean SaaS marketing templates and accessible Figma UI systems.',
    storeName: 'Maya Studio',
    storeDescription:
      'Curated SaaS dashboards, Next.js landing pages, and production-ready Figma design systems.',
    contactInfo: 'studio-nova@demo.pixelmart.com | San Francisco, CA',
  },
  {
    key: 'omar',
    name: 'Omar Farooq',
    email: `craft-byte${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=256&h=256&fit=crop',
    phone: '+1-206-555-0174',
    bio: 'Full-stack engineer sharing battle-tested Express, TypeScript, and MongoDB starter kits.',
    storeName: 'CraftByte Labs',
    storeDescription:
      'Production-ready Node.js microservices, API boilerplates, and engineering playbooks.',
    contactInfo: 'craft-byte@demo.pixelmart.com | Seattle, WA',
  },
  {
    key: 'elena',
    name: 'Elena Brooks',
    email: `canvas-flow${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=256&h=256&fit=crop',
    phone: '+1-646-555-0192',
    bio: 'Brand illustrator creating crisp vector packs, 3D visuals, and startup pitch decks.',
    storeName: 'CanvasFlow Art',
    storeDescription:
      'Vector brand identities, SaaS illustration packs, and executive presentation decks.',
    contactInfo: 'canvas-flow@demo.pixelmart.com | New York, NY',
  },
];

const DEMO_BUYERS = [
  {
    key: 'arian',
    name: 'Arian Rahman',
    email: `arian${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=256&h=256&fit=crop',
    phone: '+8801711001101',
    bio: 'Frontend developer building customer portals and digital storefronts.',
  },
  {
    key: 'nora',
    name: 'Nora Patel',
    email: `nora${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=256&h=256&fit=crop',
    phone: '+8801711001102',
    bio: 'Product lead prototyping SaaS onboarding flows and internal tools.',
  },
  {
    key: 'lucas',
    name: 'Lucas Meyer',
    email: `lucas${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=256&h=256&fit=crop',
    phone: '+8801711001103',
    bio: 'Indie founder shipping MVPs and investor presentations quickly.',
  },
  {
    key: 'sara',
    name: 'Sara Kim',
    email: `sara${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=256&h=256&fit=crop',
    phone: '+8801711001104',
    bio: 'UI/UX designer collecting reusable component kits and vector graphics.',
  },
  {
    key: 'david',
    name: 'David Chen',
    email: `david${DEMO_EMAIL_DOMAIN}`,
    image:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=256&h=256&fit=crop',
    phone: '+8801711001105',
    bio: 'Backend architect exploring scalable API templates and technical guides.',
  },
];

const DEMO_PRODUCTS = [
  // Maya Studio (4 products)
  {
    sellerKey: 'maya',
    name: 'Aurora SaaS Marketing Template',
    slug: 'aurora-saas-marketing-template',
    categorySlug: 'website-templates',
    shortDescription:
      'Conversion-focused SaaS landing template with pricing toggles, testimonials, and MDX blog.',
    fullDescription:
      'Built with Next.js App Router and Tailwind CSS, Aurora ships 14 responsive sections, interactive FAQ accordions, SEO metadata helpers, and dark/light theme tokens ready for product launches.',
    thumbnail:
      'https://images.unsplash.com/photo-1530435460869-d13625c69bbf?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1587355760421-b9de3226a046?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-aurora-saas-template',
    price: 49,
    discountPrice: 35,
    tags: ['nextjs', 'saas', 'landing-page', 'tailwind'],
    fileType: 'zip',
    fileSize: 22_400_000,
    isFeatured: true,
    daysAgo: 92,
  },
  {
    sellerKey: 'maya',
    name: 'MetricFlow Figma Design System',
    slug: 'metricflow-figma-design-system',
    categorySlug: 'ui-kits',
    shortDescription:
      'Modular Figma component library with auto-layout tables, charts, and variable tokens.',
    fullDescription:
      'Contains 420+ component variants mapped to semantic light and dark color variables, responsive grid styles, and ready-to-handoff analytics dashboard frames.',
    thumbnail:
      'https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1551434678-e076c223a692?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-metricflow-figma-system',
    price: 45,
    discountPrice: null,
    tags: ['figma', 'design-system', 'analytics', 'ui-kit'],
    fileType: 'fig',
    fileSize: 34_800_000,
    isFeatured: true,
    daysAgo: 84,
  },
  {
    sellerKey: 'maya',
    name: 'Checkout & Billing UI Components',
    slug: 'checkout-billing-ui-components',
    categorySlug: 'ui-kits',
    shortDescription:
      'Complete subscription management, invoice history, and multi-step checkout screens.',
    fullDescription:
      'Crafted for SaaS founders and product teams, featuring proration summaries, coupon states, empty states, and mobile-first payment cards in Figma and HTML/CSS tokens.',
    thumbnail:
      'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-checkout-billing-ui',
    price: 38,
    discountPrice: 29,
    tags: ['checkout', 'billing', 'saas-ui', 'figma'],
    fileType: 'fig',
    fileSize: 19_600_000,
    isFeatured: false,
    daysAgo: 71,
  },
  {
    sellerKey: 'maya',
    name: 'Minimal Portfolio & Agency Theme',
    slug: 'minimal-portfolio-agency-theme',
    categorySlug: 'website-templates',
    shortDescription:
      'Editorial portfolio site template with case-study grids, smooth filtering, and CMS schema.',
    fullDescription:
      'Designed for creative studios and solo consultants who want clean typography, fast static builds, and effortless project storytelling without visual clutter.',
    thumbnail:
      'https://images.unsplash.com/photo-1449247709967-d4461a6a6103?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-minimal-agency-theme',
    price: 34,
    discountPrice: null,
    tags: ['portfolio', 'agency', 'minimal', 'template'],
    fileType: 'zip',
    fileSize: 15_200_000,
    isFeatured: false,
    daysAgo: 63,
  },

  // CraftByte Labs (4 products)
  {
    sellerKey: 'omar',
    name: 'Auth & RBAC Express Starter Kit',
    slug: 'auth-rbac-express-starter-kit',
    categorySlug: 'source-code',
    shortDescription:
      'Express 5 + MongoDB starter with session auth, role middleware, rate limits, and tests.',
    fullDescription:
      'Skip repetitive boilerplate with clean modular routes, Zod/Joi-free validation patterns, centralized AppError handling, CORS configuration, and automated verification scripts.',
    thumbnail:
      'https://images.unsplash.com/photo-1537432376769-00f5c2f4c8d2?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-auth-rbac-express-kit',
    price: 55,
    discountPrice: 39,
    tags: ['express', 'nodejs', 'mongodb', 'auth'],
    fileType: 'zip',
    fileSize: 9_800_000,
    isFeatured: true,
    daysAgo: 88,
  },
  {
    sellerKey: 'omar',
    name: 'Realtime Analytics Pipeline SDK',
    slug: 'realtime-analytics-pipeline-sdk',
    categorySlug: 'source-code',
    shortDescription:
      'Lightweight event batching SDK with MongoDB aggregation helpers and CSV export workers.',
    fullDescription:
      'Captures high-throughput product telemetry safely with idempotent ingestion keys, configurable retry backoff, and prebuilt cohort query pipelines.',
    thumbnail:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-realtime-analytics-sdk',
    price: 64,
    discountPrice: 49,
    tags: ['analytics', 'sdk', 'pipeline', 'aggregation'],
    fileType: 'zip',
    fileSize: 11_400_000,
    isFeatured: false,
    daysAgo: 76,
  },
  {
    sellerKey: 'omar',
    name: 'Modern Backend Architecture Playbook',
    slug: 'modern-backend-architecture-playbook',
    categorySlug: 'e-books',
    shortDescription:
      '140-page engineering field guide on payments idempotency, indexing, and zero-downtime deploys.',
    fullDescription:
      'Written from real production postmortems, covering webhook verification, race-condition guards, MongoDB compound indexes, and Vercel serverless tuning.',
    thumbnail:
      'https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-backend-architecture-playbook',
    price: 26,
    discountPrice: 19,
    tags: ['ebook', 'architecture', 'mongodb', 'pdf'],
    fileType: 'pdf',
    fileSize: 7_400_000,
    isFeatured: false,
    daysAgo: 58,
  },
  {
    sellerKey: 'omar',
    name: 'API Monitoring & Alerts Boilerplate',
    slug: 'api-monitoring-alerts-boilerplate',
    categorySlug: 'source-code',
    shortDescription:
      'Health-check runner, latency histogram middleware, and Slack/webhook alert dispatcher.',
    fullDescription:
      'Drop-in Node.js service module for tracking p95 route latency, DB pool saturation, and threshold alerts with clean JSON endpoints ready for Grafana or custom dashboards.',
    thumbnail:
      'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-api-monitoring-boilerplate',
    price: 42,
    discountPrice: null,
    tags: ['monitoring', 'observability', 'nodejs', 'webhooks'],
    fileType: 'zip',
    fileSize: 8_900_000,
    isFeatured: false,
    daysAgo: 44,
  },

  // CanvasFlow Art (4 products)
  {
    sellerKey: 'elena',
    name: 'Monolith Brand Identity Guidelines',
    slug: 'monolith-brand-identity-guidelines',
    categorySlug: 'graphics',
    shortDescription:
      'Complete brand book template with logo grids, color scales, typography, and print specs.',
    fullDescription:
      'Editable Adobe Illustrator and Figma brand guideline deck built for studios handing off polished identity systems to B2B and consumer clients.',
    thumbnail:
      'https://images.unsplash.com/photo-1600940696057-0af7ed2daf74?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1633547136812-6c4baeebbeda?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-monolith-brand-guidelines',
    price: 44,
    discountPrice: 32,
    tags: ['branding', 'guidelines', 'identity', 'graphics'],
    fileType: 'psd',
    fileSize: 41_200_000,
    isFeatured: false,
    daysAgo: 79,
  },
  {
    sellerKey: 'elena',
    name: 'Abstract 3D Glassmorphism Shapes',
    slug: 'abstract-3d-glassmorphism-shapes',
    categorySlug: 'graphics',
    shortDescription:
      '40 high-resolution transparent PNG & PSD geometric renders for hero headers and cards.',
    fullDescription:
      'Studio-lit frosted glass ribbons, spheres, and torus knots exported at 4000x4000px with separated shadow layers for instant drag-and-drop placement.',
    thumbnail:
      'https://images.unsplash.com/photo-1667039487487-2af414218c49?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1668450433152-e56d7e8fe4ee?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-abstract-3d-glassmorphism',
    price: 28,
    discountPrice: null,
    tags: ['3d', 'glassmorphism', 'renders', 'hero-assets'],
    fileType: 'psd',
    fileSize: 56_000_000,
    isFeatured: false,
    daysAgo: 67,
  },
  {
    sellerKey: 'elena',
    name: 'Fintech & SaaS Vector Icons Pack',
    slug: 'fintech-saas-vector-icons-pack',
    categorySlug: 'illustrations',
    shortDescription:
      '180 dual-tone SVG and AI icons covering billing, analytics, security, and cloud workflows.',
    fullDescription:
      'Drawn on a strict 24px optical grid with customizable stroke weights and two-tone accent layers ideal for navigation bars, feature cards, and docs.',
    thumbnail:
      'https://images.unsplash.com/photo-1785807047411-1be35bbf8b93?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1752223638233-4c9545333f89?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-fintech-saas-icons',
    price: 31,
    discountPrice: 22,
    tags: ['icons', 'fintech', 'svg', 'illustrations'],
    fileType: 'svg',
    fileSize: 6_300_000,
    isFeatured: false,
    daysAgo: 52,
  },
  {
    sellerKey: 'elena',
    name: 'Enterprise Product Roadmap Deck',
    slug: 'enterprise-product-roadmap-deck',
    categorySlug: 'presentations',
    shortDescription:
      '36 executive presentation slides with quarterly timelines, KPI scorecards, and pricing matrices.',
    fullDescription:
      'Clean widescreen PPTX master templates built with native PowerPoint charts and vector diagrams so product leaders can prep quarterly business reviews fast.',
    thumbnail:
      'https://images.unsplash.com/photo-1557804506-669a67965ba0?w=800&h=600&fit=crop',
    previewImages: [
      'https://images.unsplash.com/photo-1558655146-9f40138edfeb?w=800&h=600&fit=crop',
    ],
    productFileKey: 'pixel-mart/products/files/demo-enterprise-roadmap-deck',
    price: 36,
    discountPrice: 27,
    tags: ['presentation', 'roadmap', 'pptx', 'executive'],
    fileType: 'pptx',
    fileSize: 18_100_000,
    isFeatured: false,
    daysAgo: 38,
  },
];

// Explicit order plans for the 12 demo products (2 to 3 distinct buyers per product, spread over recent months).
const DEMO_ORDER_PLANS = [
  { tranId: 'DEMO-ORD-001', buyerKey: 'arian', productSlugs: ['aurora-saas-marketing-template', 'metricflow-figma-design-system'], daysAgo: 82 },
  { tranId: 'DEMO-ORD-002', buyerKey: 'nora', productSlugs: ['aurora-saas-marketing-template', 'checkout-billing-ui-components'], daysAgo: 68 },
  { tranId: 'DEMO-ORD-003', buyerKey: 'lucas', productSlugs: ['aurora-saas-marketing-template', 'enterprise-product-roadmap-deck'], daysAgo: 34 },
  { tranId: 'DEMO-ORD-004', buyerKey: 'sara', productSlugs: ['metricflow-figma-design-system', 'fintech-saas-vector-icons-pack'], daysAgo: 51 },
  { tranId: 'DEMO-ORD-005', buyerKey: 'david', productSlugs: ['auth-rbac-express-starter-kit', 'modern-backend-architecture-playbook'], daysAgo: 74 },
  { tranId: 'DEMO-ORD-006', buyerKey: 'arian', productSlugs: ['auth-rbac-express-starter-kit', 'realtime-analytics-pipeline-sdk'], daysAgo: 46 },
  { tranId: 'DEMO-ORD-007', buyerKey: 'nora', productSlugs: ['metricflow-figma-design-system', 'minimal-portfolio-agency-theme'], daysAgo: 59 },
  { tranId: 'DEMO-ORD-008', buyerKey: 'lucas', productSlugs: ['checkout-billing-ui-components', 'auth-rbac-express-starter-kit'], daysAgo: 29 },
  { tranId: 'DEMO-ORD-009', buyerKey: 'sara', productSlugs: ['minimal-portfolio-agency-theme', 'monolith-brand-identity-guidelines'], daysAgo: 41 },
  { tranId: 'DEMO-ORD-010', buyerKey: 'david', productSlugs: ['realtime-analytics-pipeline-sdk', 'api-monitoring-alerts-boilerplate'], daysAgo: 31 },
  { tranId: 'DEMO-ORD-011', buyerKey: 'arian', productSlugs: ['modern-backend-architecture-playbook', 'api-monitoring-alerts-boilerplate'], daysAgo: 24 },
  { tranId: 'DEMO-ORD-012', buyerKey: 'nora', productSlugs: ['monolith-brand-identity-guidelines', 'abstract-3d-glassmorphism-shapes'], daysAgo: 19 },
  { tranId: 'DEMO-ORD-013', buyerKey: 'lucas', productSlugs: ['abstract-3d-glassmorphism-shapes', 'fintech-saas-vector-icons-pack'], daysAgo: 15 },
  { tranId: 'DEMO-ORD-014', buyerKey: 'sara', productSlugs: ['enterprise-product-roadmap-deck', 'abstract-3d-glassmorphism-shapes'], daysAgo: 11 },
  { tranId: 'DEMO-ORD-015', buyerKey: 'david', productSlugs: ['checkout-billing-ui-components', 'enterprise-product-roadmap-deck'], daysAgo: 8 },
  { tranId: 'DEMO-ORD-016', buyerKey: 'lucas', productSlugs: ['monolith-brand-identity-guidelines', 'modern-backend-architecture-playbook'], daysAgo: 5 },
];

const REVIEW_SAMPLES = [
  {
    rating: 5,
    comment:
      'Clean structure right out of the box. We customized the typography and shipped our production page in a single afternoon.',
  },
  {
    rating: 5,
    comment:
      'Documentation is concise and practical. Every file is organized logically with zero broken links or filler clutter.',
  },
  {
    rating: 4,
    comment:
      'Very solid quality and thoughtful visual hierarchy. Would love one or two extra dark-mode variations in a future update.',
  },
  {
    rating: 5,
    comment:
      'Saved our engineering team days of setup time. Error handling and edge cases are already thoughtfully covered.',
  },
  {
    rating: 4,
    comment:
      'Great value for the price. Easy to drop into our existing stack after minor spacing tweaks.',
  },
  {
    rating: 3,
    comment:
      'Good foundation overall and clean assets, though it took a bit of extra adjustment to match our custom brand palette.',
  },
  {
    rating: 5,
    comment:
      'Super responsive layouts and crisp exports. Our stakeholders signed off on the very first demo.',
  },
  {
    rating: 4,
    comment:
      'Well-named layers and reusable components made handoff between design and frontend smooth.',
  },
  {
    rating: 5,
    comment:
      'Exactly what I needed for a client sprint. Clear naming, consistent tokens, and reliable performance.',
  },
  {
    rating: 3,
    comment:
      'Decent starter resource that works as described; a few more starter examples would make it even stronger.',
  },
  {
    rating: 5,
    comment:
      'Attention to detail really stands out here—from responsive breakpoints down to subtle hover transitions.',
  },
  {
    rating: 4,
    comment:
      'Helpful structure and clean assets. Easy to extend without rewriting core styles or modules.',
  },
];

function assertDemoEmail(email) {
  if (!String(email || '').toLowerCase().endsWith(DEMO_EMAIL_DOMAIN)) {
    throw new Error(`Safety check failed: refusing to mutate non-demo user ${email}`);
  }
}

async function ensureDemoUser(db, auth, spec, role, password) {
  const email = spec.email.toLowerCase();
  assertDemoEmail(email);

  const users = db.collection('user');
  let existing = await users.findOne({ email });
  let action = 'existing';

  if (!existing) {
    validatePasswordStrength(password);
    await auth.api.signUpEmail({
      body: {
        name: spec.name,
        email,
        password,
        image: spec.image,
      },
    });
    existing = await users.findOne({ email });
    if (!existing) {
      throw new Error(`Failed to locate demo user after signup: ${email}`);
    }
    action = 'created';
  }

  const updates = {};
  if (existing.role !== role) updates.role = role;
  if (existing.status !== 'active') updates.status = 'active';
  if (!existing.emailVerified) updates.emailVerified = true;
  if (existing.image !== spec.image) updates.image = spec.image;
  if (existing.bio !== spec.bio) updates.bio = spec.bio;
  if (existing.phone !== spec.phone) updates.phone = spec.phone;
  if (!Array.isArray(existing.cart)) updates.cart = [];
  if (typeof existing.totalSales !== 'number') updates.totalSales = 0;
  if (typeof existing.totalEarnings !== 'number') updates.totalEarnings = 0;

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await users.updateOne({ _id: existing._id, email }, { $set: updates });
    existing = await users.findOne({ _id: existing._id });
  }

  return { doc: existing, action };
}

async function ensureApprovedSellerApplication(db, sellerDoc, spec) {
  assertDemoEmail(sellerDoc.email);
  const applications = db.collection('seller_applications');

  const existing = await applications.findOne({
    userId: sellerDoc._id,
    status: 'approved',
  });
  if (existing) {
    return { doc: existing, action: 'existing' };
  }

  const anyApp = await applications.findOne({ userId: sellerDoc._id });
  const now = new Date(Date.now() - 95 * 24 * 60 * 60 * 1000);

  if (anyApp) {
    const updated = await applications.findOneAndUpdate(
      { _id: anyApp._id, userId: sellerDoc._id },
      {
        $set: {
          status: 'approved',
          storeName: spec.storeName,
          storeDescription: spec.storeDescription,
          contactInfo: spec.contactInfo,
          reviewNote: 'Demo seller application approved',
          reviewedAt: now,
          isDemo: true,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    );
    return { doc: updated, action: 'updated' };
  }

  const doc = {
    _id: new ObjectId(),
    userId: sellerDoc._id,
    applicantName: sellerDoc.name,
    applicantEmail: sellerDoc.email,
    storeName: spec.storeName,
    storeDescription: spec.storeDescription,
    contactInfo: spec.contactInfo,
    status: 'approved',
    reviewNote: 'Demo seller application approved',
    reviewedBy: null,
    reviewedAt: now,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  await applications.insertOne(doc);
  return { doc, action: 'created' };
}

async function upsertDemoProducts(db, sellersByKey, categoryMap) {
  const products = db.collection('products');
  let created = 0;
  let updated = 0;
  const seededDocs = new Map();

  for (const spec of DEMO_PRODUCTS) {
    const seller = sellersByKey.get(spec.sellerKey);
    const category = categoryMap.get(spec.categorySlug);

    if (!seller) {
      throw new Error(`Missing demo seller for key: ${spec.sellerKey}`);
    }
    if (!category) {
      throw new Error(`Missing active category for slug: ${spec.categorySlug}`);
    }

    const existing = await products.findOne({
      $or: [{ slug: spec.slug }, { name: spec.name, sellerId: seller.doc._id }],
    });

    const createdAt = new Date(Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000);
    const now = new Date();

    if (existing) {
      if (String(existing.sellerId) !== String(seller.doc._id)) {
        throw new Error(
          `Product "${spec.name}" belongs to another user; refusing to modify.`
        );
      }

      const refreshed = await products.findOneAndUpdate(
        { _id: existing._id, sellerId: seller.doc._id },
        {
          $set: {
            name: spec.name,
            slug: spec.slug,
            categoryId: category.id,
            category,
            shortDescription: spec.shortDescription,
            fullDescription: spec.fullDescription,
            thumbnail: spec.thumbnail,
            previewImages: spec.previewImages,
            productFileKey: spec.productFileKey,
            price: spec.price,
            discountPrice: spec.discountPrice,
            tags: spec.tags,
            fileType: spec.fileType,
            fileSize: spec.fileSize,
            status: 'approved',
            isFeatured: spec.isFeatured,
            creator: {
              id: seller.doc._id,
              name: seller.doc.name,
              image: seller.doc.image ?? null,
              storeName: seller.spec.storeName,
            },
            isDemo: true,
            updatedAt: now,
          },
        },
        { returnDocument: 'after' }
      );
      updated += 1;
      seededDocs.set(spec.slug, refreshed);
      continue;
    }

    const doc = {
      _id: new ObjectId(),
      sellerId: seller.doc._id,
      name: spec.name,
      slug: spec.slug,
      categoryId: category.id,
      category,
      shortDescription: spec.shortDescription,
      fullDescription: spec.fullDescription,
      thumbnail: spec.thumbnail,
      previewImages: spec.previewImages,
      productFileKey: spec.productFileKey,
      price: spec.price,
      discountPrice: spec.discountPrice,
      tags: spec.tags,
      fileType: spec.fileType,
      fileSize: spec.fileSize,
      status: 'approved',
      isFeatured: spec.isFeatured,
      rejectionReason: null,
      reviewedBy: null,
      reviewedAt: createdAt,
      archivedAt: null,
      salesCount: 0,
      totalSales: 0,
      rating: 0,
      reviewCount: 0,
      creator: {
        id: seller.doc._id,
        name: seller.doc.name,
        image: seller.doc.image ?? null,
        storeName: seller.spec.storeName,
      },
      isDemo: true,
      createdAt,
      updatedAt: createdAt,
    };

    await products.insertOne(doc);
    created += 1;
    seededDocs.set(spec.slug, doc);
  }

  return { created, updated, productsBySlug: seededDocs };
}

function buildOrderFromProducts(buyerDoc, productDocs, transactionId, daysAgo, exchangeRate) {
  let subtotal = 0;
  let discount = 0;
  let finalAmount = 0;
  let totalCommission = 0;
  let totalSellerEarning = 0;

  const items = productDocs.map((product) => {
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
      sellerId: product.sellerId,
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
      lastDownloadedAt: null,
      downloadCount: 0,
    };
  });

  const usdAmount = roundCurrency(finalAmount);
  const bdtAmount = roundCurrency(usdAmount * exchangeRate);
  const paidAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

  return {
    _id: new ObjectId(),
    buyerId: buyerDoc._id,
    transactionId,
    isDemo: true,
    status: 'paid',
    currency: 'BDT',
    subtotal: roundCurrency(subtotal),
    discount: roundCurrency(discount),
    finalAmount: usdAmount,
    usdAmount,
    exchangeRate,
    bdtAmount,
    totalCommission: roundCurrency(totalCommission),
    totalSellerEarning: roundCurrency(totalSellerEarning),
    paymentMethod: 'sslcommerz',
    paymentDetails: {
      gateway: 'sslcommerz',
      transactionId,
      validationId: `DEMO-VAL-${transactionId.replace(/^DEMO-/, '')}`,
      bankTranId: `DEMO-BANK-${transactionId.replace(/^DEMO-/, '')}`,
      cardType: 'VISA-Demo',
      cardBrand: 'VISA',
      cardIssuer: 'Demo Sandbox Bank',
      cardIssuerCountry: 'Bangladesh',
      currency: 'BDT',
      paidAmount: bdtAmount,
      validatedAt: paidAt,
    },
    items,
    paidAt,
    createdAt: paidAt,
    updatedAt: paidAt,
  };
}

async function insertIdempotentDemoOrder(
  db,
  buyerDoc,
  productDocs,
  transactionId,
  daysAgo,
  exchangeRate,
  demoSellerEmails
) {
  if (!String(transactionId).startsWith('DEMO-')) {
    throw new Error(`Demo transactionId must start with "DEMO-": ${transactionId}`);
  }
  assertDemoEmail(buyerDoc.email);

  const orders = db.collection('orders');
  const existing = await orders.findOne({ transactionId });
  if (existing) {
    return { doc: existing, action: 'existing' };
  }

  const orderDoc = buildOrderFromProducts(
    buyerDoc,
    productDocs,
    transactionId,
    daysAgo,
    exchangeRate
  );
  await orders.insertOne(orderDoc);

  // Mirror real payment side effects strictly for new demo orders:
  // increment product salesCount/totalSales, and increment ONLY @demo.pixelmart.com seller totals.
  const products = db.collection('products');
  const users = db.collection('user');
  const now = new Date();
  const sellerAgg = new Map();

  for (const item of orderDoc.items) {
    await products.updateOne(
      { _id: item.productId },
      {
        $inc: { salesCount: 1, totalSales: 1 },
        $set: { updatedAt: now },
      }
    );

    const sellerKey = String(item.sellerId);
    const prev = sellerAgg.get(sellerKey) || {
      sellerId: item.sellerId,
      salesCount: 0,
      earnings: 0,
    };
    prev.salesCount += 1;
    prev.earnings = roundCurrency(prev.earnings + Number(item.sellerEarning || 0));
    sellerAgg.set(sellerKey, prev);
  }

  for (const sellerUpdate of sellerAgg.values()) {
    const sellerEmail = demoSellerEmails.get(String(sellerUpdate.sellerId));
    if (sellerEmail && sellerEmail.endsWith(DEMO_EMAIL_DOMAIN)) {
      await users.updateOne(
        { _id: sellerUpdate.sellerId, email: sellerEmail },
        {
          $inc: {
            totalSales: sellerUpdate.salesCount,
            totalEarnings: sellerUpdate.earnings,
          },
          $set: { updatedAt: now },
        }
      );
    }
  }

  return { doc: orderDoc, action: 'created' };
}

/**
 * Seed 3 demo sellers (4 approved products each), 5 demo buyers, paid demo orders,
 * and 1-3 realistic reviews per approved product without modifying real users or orders.
 */
export async function seedDemo({ database = null, client = null, config = env } = {}) {
  const db = database || (await connectDB());
  const activeClient = client ?? getClient();
  const password = config.demoPassword || 'Demo1234';
  const exchangeRate = Number(config.usdToBdtRate) > 0 ? Number(config.usdToBdtRate) : 125;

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

  const auth = createAuth(db, activeClient);

  // 1. Ensure 3 demo sellers + approved seller applications
  const sellersByKey = new Map();
  const demoSellerEmails = new Map();
  let sellersCreated = 0;
  let applicationsCreated = 0;

  for (const spec of DEMO_SELLERS) {
    const userRes = await ensureDemoUser(db, auth, spec, 'seller', password);
    if (userRes.action === 'created') sellersCreated += 1;

    const appRes = await ensureApprovedSellerApplication(db, userRes.doc, spec);
    if (appRes.action === 'created') applicationsCreated += 1;

    sellersByKey.set(spec.key, { doc: userRes.doc, spec });
    demoSellerEmails.set(String(userRes.doc._id), userRes.doc.email);
  }

  // 2. Ensure 5 demo buyers
  const buyersByKey = new Map();
  const buyerList = [];
  let buyersCreated = 0;

  for (const spec of DEMO_BUYERS) {
    const userRes = await ensureDemoUser(db, auth, spec, 'buyer', password);
    if (userRes.action === 'created') buyersCreated += 1;
    buyersByKey.set(spec.key, userRes.doc);
    buyerList.push(userRes.doc);
  }

  // 3. Upsert 12 approved products (4 per demo seller)
  const productRes = await upsertDemoProducts(db, sellersByKey, categoryMap);

  // 4. Create deterministic paid demo orders for all 12 new demo products
  let ordersCreated = 0;
  let ordersExisting = 0;

  for (const plan of DEMO_ORDER_PLANS) {
    const buyer = buyersByKey.get(plan.buyerKey);
    const items = plan.productSlugs.map((slug) => productRes.productsBySlug.get(slug));
    const res = await insertIdempotentDemoOrder(
      db,
      buyer,
      items,
      plan.tranId,
      plan.daysAgo,
      exchangeRate,
      demoSellerEmails
    );
    if (res.action === 'created') ordersCreated += 1;
    else ordersExisting += 1;
  }

  // 5. Ensure EVERY approved product in the DB has at least 1-2 demo orders so every
  //    approved product can receive 1-3 reviews strictly from buyers with a demo order.
  const allApprovedProducts = await db
    .collection('products')
    .find({ status: 'approved' })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  const ordersCollection = db.collection('orders');
  const reviewsCollection = db.collection('reviews');

  for (let i = 0; i < allApprovedProducts.length; i += 1) {
    const product = allApprovedProducts[i];
    const demoOrdersForProduct = await ordersCollection
      .find({
        isDemo: true,
        status: 'paid',
        'items.productId': product._id,
      })
      .toArray();

    const targetMinDemoOrders = product.isFeatured ? 2 : 1;
    if (demoOrdersForProduct.length < targetMinDemoOrders) {
      const existingBuyerIds = new Set(demoOrdersForProduct.map((o) => String(o.buyerId)));
      let slot = 1;
      for (const candidateBuyer of buyerList) {
        if (demoOrdersForProduct.length + (slot - 1) >= targetMinDemoOrders) break;
        if (existingBuyerIds.has(String(candidateBuyer._id))) continue;
        // Safety guard: never create self-purchase order
        if (String(candidateBuyer._id) === String(product.sellerId)) continue;

        const shortId = String(product._id).slice(-8).toUpperCase();
        const tranId = `DEMO-EXT-${shortId}-${slot}`;
        const res = await insertIdempotentDemoOrder(
          db,
          candidateBuyer,
          [product],
          tranId,
          12 + ((i * 7 + slot * 5) % 60),
          exchangeRate,
          demoSellerEmails
        );
        if (res.action === 'created') ordersCreated += 1;
        else ordersExisting += 1;
        slot += 1;
      }
    }
  }

  // 6. Create 1 to 3 reviews per approved product strictly from buyers with a paid demo order
  let reviewsCreated = 0;
  let reviewsExisting = 0;

  for (let i = 0; i < allApprovedProducts.length; i += 1) {
    const product = allApprovedProducts[i];
    const existingReviews = await reviewsCollection
      .find({ productId: product._id })
      .toArray();

    const hasDemoReview = existingReviews.some((r) => r.isDemo === true);
    const existingReviewerIds = new Set(
      existingReviews.map((r) => String(r.buyerId ?? r.userId))
    );

    const paidDemoOrders = await ordersCollection
      .find({
        isDemo: true,
        status: 'paid',
        'items.productId': product._id,
      })
      .sort({ paidAt: 1, _id: 1 })
      .toArray();

    if (!paidDemoOrders.length) {
      continue;
    }

    // Target 1 to 3 total reviews per product, ensuring at least 1 review comes from a demo order.
    const desiredTotal = Math.min(3, Math.max(1, (i % 3) + 1));
    const maxAdditional = Math.max(0, 3 - existingReviews.length);
    const neededAdditional =
      existingReviews.length >= desiredTotal
        ? hasDemoReview
          ? 0
          : Math.min(1, maxAdditional)
        : Math.min(desiredTotal - existingReviews.length, maxAdditional);

    let addedForProduct = 0;
    for (let j = 0; j < paidDemoOrders.length; j += 1) {
      const order = paidDemoOrders[j];
      const buyerId = order.buyerId;
      const buyerKey = String(buyerId);

      // Skip if this buyer already reviewed the product (unique index productId + buyerId)
      if (existingReviewerIds.has(buyerKey)) {
        if (existingReviews.some((r) => String(r.buyerId) === buyerKey && r.isDemo)) {
          reviewsExisting += 1;
        }
        continue;
      }

      if (addedForProduct >= neededAdditional) {
        break;
      }

      const sample = REVIEW_SAMPLES[(i * 3 + j) % REVIEW_SAMPLES.length];
      const reviewDate = new Date(
        Math.min(
          Date.now() - 60 * 60 * 1000,
          new Date(order.paidAt || order.createdAt || Date.now()).getTime() +
            (j + 2) * 24 * 60 * 60 * 1000
        )
      );

      await reviewsCollection.insertOne({
        _id: new ObjectId(),
        productId: product._id,
        sellerId: product.sellerId,
        buyerId,
        orderId: order._id,
        rating: sample.rating,
        comment: sample.comment,
        isDemo: true,
        createdAt: reviewDate,
        updatedAt: reviewDate,
      });

      existingReviewerIds.add(buyerKey);
      addedForProduct += 1;
      reviewsCreated += 1;
    }

    await recalculateProductRating(product._id, db);
  }

  return {
    sellers: { total: DEMO_SELLERS.length, created: sellersCreated, applicationsCreated },
    buyers: { total: DEMO_BUYERS.length, created: buyersCreated },
    products: { created: productRes.created, updated: productRes.updated, total: DEMO_PRODUCTS.length },
    orders: { created: ordersCreated, existing: ordersExisting },
    reviews: { created: reviewsCreated, existing: reviewsExisting, approvedProductsCovered: allApprovedProducts.length },
  };
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectExecution) {
  try {
    const result = await seedDemo();
    console.log('Seeded demo data:', JSON.stringify(result));
  } catch (error) {
    console.error('Failed to seed demo data:', error.message);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}
