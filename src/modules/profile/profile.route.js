import { Router } from 'express';
import { verifyToken } from '../../middlewares/auth.js';
import { getMyProfile, updateMyProfile } from './profile.controller.js';

const router = Router();

router.use(verifyToken);

router.get('/', getMyProfile);
router.patch('/', updateMyProfile);
router.put('/', updateMyProfile);

export default router;
