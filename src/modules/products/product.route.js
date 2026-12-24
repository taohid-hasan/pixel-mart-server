import { Router } from 'express';
import {
  browsePublicProducts,
  getPublicProductDetails,
  listFeaturedProducts,
  listRecentProducts,
  listTrendingProducts,
} from './product.controller.js';

const router = Router();

router.get('/', browsePublicProducts);
router.get('/featured', listFeaturedProducts);
router.get('/trending', listTrendingProducts);
router.get('/recent', listRecentProducts);
router.get('/:id', getPublicProductDetails);

export default router;
