import { Router } from 'express';
import { getSellerProfile, listFeaturedSellers } from './seller.controller.js';

const router = Router();

router.get('/featured', listFeaturedSellers);
router.get('/:id', getSellerProfile);

export default router;
