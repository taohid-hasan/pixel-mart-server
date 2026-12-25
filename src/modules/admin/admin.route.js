import { Router } from 'express';
import { verifyAdmin, verifyToken } from '../../middlewares/auth.js';
import {
  approveProduct,
  archiveProduct,
  blockUser,
  deleteProduct,
  getOrders,
  getPayments,
  getProducts,
  getUser,
  getUsers,
  rejectProduct,
  unblockUser,
  updateUserRole,
  updateUserStatus,
} from './admin.controller.js';

const router = Router();

router.use(verifyToken, verifyAdmin);

// User management
router.get('/users', getUsers);
router.get('/users/:id', getUser);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/block', blockUser);
router.patch('/users/:id/unblock', unblockUser);
router.patch('/users/:id/status', updateUserStatus);

// Product moderation
router.get('/products', getProducts);
router.patch('/products/:id/approve', approveProduct);
router.patch('/products/:id/reject', rejectProduct);
router.patch('/products/:id/archive', archiveProduct);
router.delete('/products/:id', deleteProduct);

// Orders & payments inspection (read-only; no manual paid override)
router.get('/orders', getOrders);
router.get('/payments', getPayments);

export default router;
