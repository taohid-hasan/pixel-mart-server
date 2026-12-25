import { Router } from 'express';
import {
  verifyAdmin,
  verifyBuyer,
  verifySeller,
  verifyToken,
} from '../../middlewares/auth.js';
import {
  fetchAdminAnalytics,
  fetchBuyerAnalytics,
  fetchSellerAnalytics,
} from './analytics.controller.js';

const router = Router();

router.get('/buyer', verifyToken, verifyBuyer, fetchBuyerAnalytics);
router.get('/seller', verifyToken, verifySeller, fetchSellerAnalytics);
router.get('/admin', verifyToken, verifyAdmin, fetchAdminAnalytics);

export default router;
