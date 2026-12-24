import { Router } from 'express';
import { verifyBuyer, verifyToken } from '../../middlewares/auth.js';
import {
  addCartItem,
  clearCartItems,
  getCartSummary,
  listCart,
  removeCartItem,
} from './cart.controller.js';

const router = Router();

router.use(verifyToken, verifyBuyer);

router.get('/', listCart);
router.get('/summary', getCartSummary);
router.post('/', addCartItem);
router.delete('/', clearCartItems);
router.delete('/:productId', removeCartItem);

export default router;
