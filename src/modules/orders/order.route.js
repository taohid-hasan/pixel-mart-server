import { Router } from 'express';
import { verifyBuyer, verifyToken } from '../../middlewares/auth.js';
import {
  handlePaymentCancel,
  handlePaymentFail,
  handlePaymentIpn,
  handlePaymentSuccess,
  initOrderPayment,
} from './order.controller.js';

const router = Router();

// Buyer checkout initialization
router.post('/init', verifyToken, verifyBuyer, initOrderPayment);

// SSLCommerz gateway callbacks (POST form redirects, GET fallbacks, and IPN)
router.all('/payment/success', handlePaymentSuccess);
router.all('/payment/success/:tranId', handlePaymentSuccess);
router.all('/payment/fail', handlePaymentFail);
router.all('/payment/fail/:tranId', handlePaymentFail);
router.all('/payment/cancel', handlePaymentCancel);
router.all('/payment/cancel/:tranId', handlePaymentCancel);
router.post('/payment/ipn', handlePaymentIpn);

export default router;
