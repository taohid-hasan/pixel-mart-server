import { env } from '../../config/env.js';
import { sendResponse } from '../../utils/sendResponse.js';
import {
  confirmOrderPayment,
  initiateCheckout,
  markPendingOrderStatus,
} from './order.service.js';
import {
  extractCallbackParams,
  validateInitCheckoutInput,
} from './order.validation.js';

function resolveCallbackBaseUrl(req) {
  if (env.serverUrl) {
    return env.serverUrl;
  }
  const host = req.get('host');
  return `${req.protocol}://${host}`;
}

function buildClientRedirectUrl(path, params = {}) {
  const base = env.clientUrl.replace(/\/+$/, '');
  const url = new URL(`${base}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/**
 * POST /api/orders/init - Create pending order from cart and initialize SSLCommerz payment.
 */
export async function initOrderPayment(req, res) {
  const { phone } = validateInitCheckoutInput(req.body);
  const callbackBaseUrl = resolveCallbackBaseUrl(req);
  const result = await initiateCheckout(req.user, { callbackBaseUrl, phone });

  return sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Payment session initiated',
    data: {
      orderId: result.order.id,
      transactionId: result.order.transactionId,
      subtotal: result.order.subtotal,
      discount: result.order.discount,
      finalAmount: result.order.finalAmount,
      currency: result.order.currency,
      gatewayUrl: result.gatewayUrl,
    },
  });
}

/**
 * POST/GET /api/orders/payment/success - Validate payment and redirect buyer to client success page.
 */
export async function handlePaymentSuccess(req, res) {
  const { tranId, valId } = extractCallbackParams(req);

  try {
    const { order } = await confirmOrderPayment({ tranId, valId });
    return res.redirect(
      303,
      buildClientRedirectUrl('/payment/success', {
        tranId: order.transactionId,
        orderId: order.id,
      })
    );
  } catch (error) {
    return res.redirect(
      303,
      buildClientRedirectUrl('/payment/fail', {
        tranId,
        reason: error.message || 'Payment validation failed',
      })
    );
  }
}

/**
 * POST/GET /api/orders/payment/fail - Mark pending order failed and redirect to client fail page.
 */
export async function handlePaymentFail(req, res) {
  const { tranId, error } = extractCallbackParams(req);
  await markPendingOrderStatus({
    tranId,
    status: 'failed',
    reason: error || 'Payment failed',
  });

  return res.redirect(
    303,
    buildClientRedirectUrl('/payment/fail', {
      tranId,
      reason: error || 'Payment failed',
    })
  );
}

/**
 * POST/GET /api/orders/payment/cancel - Mark pending order cancelled and redirect to client cancel page.
 */
export async function handlePaymentCancel(req, res) {
  const { tranId } = extractCallbackParams(req);
  await markPendingOrderStatus({
    tranId,
    status: 'cancelled',
    reason: 'Payment cancelled by user',
  });

  return res.redirect(
    303,
    buildClientRedirectUrl('/payment/cancel', { tranId })
  );
}

/**
 * POST /api/orders/payment/ipn - Idempotent server-to-server SSLCommerz IPN handler.
 */
export async function handlePaymentIpn(req, res) {
  const { tranId, valId } = extractCallbackParams(req);
  const { order, alreadyProcessed } = await confirmOrderPayment({ tranId, valId });

  return sendResponse(res, {
    statusCode: 200,
    success: true,
    message: alreadyProcessed
      ? 'Payment already confirmed'
      : 'Payment validated and confirmed',
    data: order,
    meta: { alreadyProcessed },
  });
}
