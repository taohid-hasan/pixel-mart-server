import { Router } from 'express';
import { verifyBuyer, verifyToken } from '../../middlewares/auth.js';
import {
  downloadPurchasedProduct,
  getOwnOrder,
  handlePaymentCancel,
  handlePaymentFail,
  handlePaymentIpn,
  handlePaymentSuccess,
  initOrderPayment,
  listOwnOrders,
} from './order.controller.js';

const router = Router();

// SSLCommerz gateway callbacks (POST form redirects, GET fallbacks, and IPN)
router.all('/payment/success', handlePaymentSuccess);
router.all('/payment/success/:tranId', handlePaymentSuccess);
router.all('/payment/fail', handlePaymentFail);
router.all('/payment/fail/:tranId', handlePaymentFail);
router.all('/payment/cancel', handlePaymentCancel);
router.all('/payment/cancel/:tranId', handlePaymentCancel);
router.post('/payment/ipn', handlePaymentIpn);

// Authenticated buyer order and download endpoints
router.post('/init', verifyToken, verifyBuyer, initOrderPayment);
router.get('/', verifyToken, verifyBuyer, listOwnOrders);
router.get('/download/:productId', verifyToken, verifyBuyer, downloadPurchasedProduct);
router.get('/:orderId/download/:productId', verifyToken, verifyBuyer, downloadPurchasedProduct);
router.get('/:id', verifyToken, verifyBuyer, getOwnOrder);

export default router;
