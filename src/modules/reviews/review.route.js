import { Router } from 'express';
import { verifyBuyer, verifyToken } from '../../middlewares/auth.js';
import {
  createReview,
  deleteReview,
  listLatestReviews,
  listProductReviews,
  updateReview,
} from './review.controller.js';

const router = Router();

router.get('/latest', listLatestReviews);
router.get('/product/:productId', listProductReviews);

router.post('/', verifyToken, verifyBuyer, createReview);
router.patch('/:id', verifyToken, verifyBuyer, updateReview);
router.put('/:id', verifyToken, verifyBuyer, updateReview);
router.delete('/:id', verifyToken, verifyBuyer, deleteReview);

export default router;
