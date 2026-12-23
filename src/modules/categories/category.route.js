import { Router } from 'express';
import { listActiveCategories } from './category.controller.js';

const router = Router();

router.get('/', listActiveCategories);

export default router;
