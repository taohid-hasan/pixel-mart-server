import { Router } from 'express';
import { env } from '../../config/env.js';
import { createRateLimiter } from '../../middlewares/rateLimit.js';
import { recommendProducts } from './recommendation.controller.js';

const router = Router();

const recommendationLimiter = createRateLimiter({
  windowMs: env.recommendationRateLimitWindowMs,
  max: env.recommendationRateLimitMax,
  message: 'Too many recommendation requests. Please wait a moment and try again.',
});

router.post('/', recommendationLimiter, recommendProducts);

export default router;
