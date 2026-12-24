import { Router } from 'express';
import { listLatestReviews } from './review.controller.js';

const router = Router();

router.get('/latest', listLatestReviews);

export default router;
