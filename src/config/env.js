import 'dotenv/config';

const parseOrigins = (...rawValues) => {
  const origins = rawValues
    .flatMap((raw) => (raw ? String(raw).split(',') : []))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return origins.length > 0 ? [...new Set(origins)] : ['http://localhost:3000'];
};

const allowedOrigins = parseOrigins(process.env.CLIENT_URL, process.env.CORS_ORIGINS);
const parsedUsdToBdtRate = Number(process.env.USD_TO_BDT_RATE);

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGO_URI?.trim() || '',
  dbName: process.env.DB_NAME?.trim() || undefined,
  clientUrl: allowedOrigins[0] || 'http://localhost:3000',
  allowedOrigins,
  betterAuthSecret: process.env.BETTER_AUTH_SECRET?.trim() || undefined,
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
  adminName: process.env.ADMIN_NAME?.trim() || 'PixelMart Admin',
  adminEmail: process.env.ADMIN_EMAIL?.trim().toLowerCase() || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  seedSellerName: process.env.SEED_SELLER_NAME?.trim() || 'PixelMart Demo Seller',
  seedSellerEmail: process.env.SEED_SELLER_EMAIL?.trim().toLowerCase() || '',
  seedSellerPassword: process.env.SEED_SELLER_PASSWORD || '',
  demoPassword: process.env.DEMO_PASSWORD || 'Demo1234',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY?.trim() || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET?.trim() || '',
  maxProductFileSizeBytes:
    (Number(process.env.MAX_PRODUCT_FILE_SIZE_MB) || 100) * 1024 * 1024,
  maxImageFileSizeBytes:
    (Number(process.env.MAX_IMAGE_FILE_SIZE_MB) || 5) * 1024 * 1024,
  serverUrl: process.env.SERVER_URL?.trim().replace(/\/+$/, '') || '',
  sslcStoreId: process.env.SSLC_STORE_ID?.trim() || '',
  sslcStorePassword: process.env.SSLC_STORE_PASSWORD?.trim() || '',
  sslcIsLive: process.env.SSLC_IS_LIVE === 'true',
  sslcCurrency: process.env.SSLC_CURRENCY?.trim().toUpperCase() || 'BDT',
  sslcTimeoutMs: Number(process.env.SSLC_TIMEOUT_MS) || 10000,
  usdToBdtRate:
    Number.isFinite(parsedUsdToBdtRate) && parsedUsdToBdtRate > 0
      ? parsedUsdToBdtRate
      : 125,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 8000,
  recommendationRateLimitMax:
    Number(process.env.RECOMMENDATION_RATE_LIMIT_MAX) || 10,
  recommendationRateLimitWindowMs:
    Number(process.env.RECOMMENDATION_RATE_LIMIT_WINDOW_MS) || 60_000,
};
