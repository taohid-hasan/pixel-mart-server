import { Router } from 'express';
import { verifyAdmin, verifyBuyer, verifyToken } from '../../middlewares/auth.js';
import {
  approveApplication,
  getMyApplicationStatus,
  listApplications,
  rejectApplication,
  reviewApplication,
  submitApplication,
} from './sellerApplication.controller.js';

const router = Router();

router.use(verifyToken);

router.post('/', verifyBuyer, submitApplication);
router.get('/me', getMyApplicationStatus);

router.get('/', verifyAdmin, listApplications);
router.patch('/:id/approve', verifyAdmin, approveApplication);
router.patch('/:id/reject', verifyAdmin, rejectApplication);
router.patch('/:id', verifyAdmin, reviewApplication);

export default router;
