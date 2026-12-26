import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { getAuth } from './config/auth.js';
import { corsMiddleware } from './config/cors.js';
import { verifyAdmin, verifyBuyer, verifySeller, verifyToken } from './middlewares/auth.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import {
  fetchAdminAnalytics,
  fetchBuyerAnalytics,
  fetchSellerAnalytics,
} from './modules/analytics/analytics.controller.js';
import adminRoutes from './modules/admin/admin.route.js';
import analyticsRoutes from './modules/analytics/analytics.route.js';
import categoryRoutes from './modules/categories/category.route.js';
import cartRoutes from './modules/cart/cart.route.js';
import healthRoutes from './modules/health/health.route.js';
import orderRoutes from './modules/orders/order.route.js';
import publicProductRoutes from './modules/products/product.route.js';
import sellerProductRoutes from './modules/products/sellerProduct.route.js';
import profileRoutes from './modules/profile/profile.route.js';
import recommendationRoutes from './modules/recommendations/recommendation.route.js';
import adminReviewRoutes from './modules/reviews/adminReview.route.js';
import reviewRoutes from './modules/reviews/review.route.js';
import sellerReviewRoutes from './modules/reviews/sellerReview.route.js';
import sellerApplicationRoutes from './modules/seller-applications/sellerApplication.route.js';
import sellerRoutes from './modules/sellers/seller.route.js';
import { sendResponse } from './utils/sendResponse.js';

const app = express();

// Trust Vercel / reverse proxy headers for client IP and protocol detection.
app.set('trust proxy', 1);

app.use(corsMiddleware);

// Mount Better Auth before express.json() so it reads the raw request body stream.
app.all('/api/auth/*splat', async (req, res, next) => {
  try {
    const auth = await getAuth();
    return await toNodeHandler(auth)(req, res);
  } catch (error) {
    return next(error);
  }
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'PixelMart API is running',
    data: { health: '/api/health' },
  });
});

app.get('/favicon.ico', (_req, res) => res.status(204).end());

app.use('/api/health', healthRoutes);
app.use('/health', healthRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', publicProductRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/sellers', sellerRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/analytics', analyticsRoutes);
app.get('/api/buyer/analytics', verifyToken, verifyBuyer, fetchBuyerAnalytics);
app.use('/api/profile', profileRoutes);
app.get('/api/seller/analytics', verifyToken, verifySeller, fetchSellerAnalytics);
app.use('/api/seller/products', sellerProductRoutes);
app.use('/api/seller/reviews', sellerReviewRoutes);
app.get('/api/admin/analytics', verifyToken, verifyAdmin, fetchAdminAnalytics);
app.use('/api/admin/reviews', adminReviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/seller-applications', sellerApplicationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
export default app;
