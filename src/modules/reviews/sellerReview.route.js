import { Router } from 'express';
import { verifySeller, verifyToken } from '../../middlewares/auth.js';
import { getSellerReviews } from './review.controller.js';

const router = Router();

router.use(verifyToken, verifySeller);

router.get('/', getSellerReviews);

export default router;
