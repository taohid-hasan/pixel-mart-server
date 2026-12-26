import 'dotenv/config';

const parseOrigins = (rawUrl) => {
  if (!rawUrl) return ['http://localhost:3000'];

  return rawUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGO_URI?.trim() || '',
  dbName: process.env.DB_NAME?.trim() || undefined,
  clientUrl: process.env.CLIENT_URL?.trim() || 'http://localhost:3000',
  allowedOrigins: parseOrigins(process.env.CLIENT_URL),
  betterAuthSecret: process.env.BETTER_AUTH_SECRET?.trim() || undefined,
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
  adminName: process.env.ADMIN_NAME?.trim() || 'PixelMart Admin',
  adminEmail: process.env.ADMIN_EMAIL?.trim().toLowerCase() || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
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
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 8000,
  recommendationRateLimitMax:
    Number(process.env.RECOMMENDATION_RATE_LIMIT_MAX) || 10,
  recommendationRateLimitWindowMs:
    Number(process.env.RECOMMENDATION_RATE_LIMIT_WINDOW_MS) || 60_000,
};
