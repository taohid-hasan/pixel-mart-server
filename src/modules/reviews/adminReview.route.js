import { Router } from 'express';
import { verifyAdmin, verifyToken } from '../../middlewares/auth.js';
import { getAdminReviews, moderateDeleteReview } from './review.controller.js';

const router = Router();

router.use(verifyToken, verifyAdmin);

router.get('/', getAdminReviews);
router.delete('/:id', moderateDeleteReview);

export default router;
