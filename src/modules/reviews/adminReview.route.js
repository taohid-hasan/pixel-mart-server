import { Router } from 'express';
import { verifyAdmin, verifyToken } from '../../middlewares/auth.js';
import { moderateDeleteReview } from './review.controller.js';

const router = Router();

router.use(verifyToken, verifyAdmin);

router.delete('/:id', moderateDeleteReview);

export default router;
